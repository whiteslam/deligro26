import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:latlong2/latlong.dart';
import 'package:uuid/uuid.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../models/phone_order.dart';
import '../../state/orders.dart';
import '../../state/providers.dart';
import '../../state/session.dart';
import '../../theme/app_theme.dart';
import '../../widgets/async_view.dart';
import '../../widgets/zone_picker.dart';
import '../vendors/onboard/map_pin_picker.dart';
import 'dish_picker_sheet.dart';

const newOrderPath = '/new-order';

/// Takes an order for a customer who rang, and places it on the account that
/// holds their number: they see and track it in their own app. The website's
/// "Take a phone order", behind the same `manager.phone_orders` switch.
///
/// One page, not a wizard: a caller names the dish before the address as often
/// as not. The total stays at the bottom, because it is what they ask next.
class NewOrderScreen extends ConsumerWidget {
  const NewOrderScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final noZones = ref.watch(managerMeProvider).value?.hasNoZones ?? false;
    if (noZones) {
      return Scaffold(
        appBar: AppBar(title: const Text('Take a phone order')),
        body: const Padding(padding: EdgeInsets.all(16), child: NoZonesNotice()),
      );
    }
    final desk = ref.watch(phoneDeskProvider);
    final data = desk.value;
    if (data != null) return _Composer(desk: data);
    return Scaffold(
      appBar: AppBar(title: const Text('Take a phone order')),
      body: AsyncView(
        value: desk,
        onRetry: () => ref.invalidate(phoneDeskProvider),
        builder: (_) => const SizedBox.shrink(),
      ),
    );
  }
}

class _Composer extends ConsumerStatefulWidget {
  const _Composer({required this.desk});
  final PhoneDesk desk;

  @override
  ConsumerState<_Composer> createState() => _ComposerState();
}

class _ComposerState extends ConsumerState<_Composer> {
  final _phone = TextEditingController();
  final _name = TextEditingController();
  final _address = TextEditingController();
  final _note = TextEditingController();

  /// Where focus rests when no field has it. A closing sheet gives focus back to
  /// whoever had it last; without this that is the phone field, and its keyboard
  /// covers the dishes just picked.
  final _rest = FocusNode(skipTraversal: true);

  Caller? _caller;
  DeskShop? _shop;
  DeskMenu? _menu;
  LatLng? _pin;
  final Map<String, int> _qty = {};

  bool _finding = false;
  bool _loadingMenu = false;
  bool _placing = false;
  String? _phoneError;
  String? _menuError;
  String? _error;
  PlacedOrder? _placed;

  /// The submit the server may already have acted on: an unchanged order is
  /// resent under the same id, so a lost answer never becomes a second order.
  ({String body, String id})? _sent;

  @override
  void dispose() {
    for (final t in [_phone, _name, _address, _note]) {
      t.dispose();
    }
    _rest.dispose();
    super.dispose();
  }

  List<({DeskDish dish, int qty})> get _lines => [
    for (final d in _menu?.items ?? const <DeskDish>[])
      if ((_qty[d.id] ?? 0) > 0) (dish: d, qty: _qty[d.id]!),
  ];

  int get _subtotal => _lines.fold(0, (sum, l) => sum + l.dish.price * l.qty);

  bool get _started => _phone.text.isNotEmpty || _shop != null || _pin != null || _address.text.isNotEmpty;

  /// The words for [e], or null when it signed the manager out.
  String? _say(Object e) {
    if (e is! ApiException) return 'Something went wrong. Please try again.';
    if (e.unauthorized) {
      handleUnauthorized(ref, e);
      return null;
    }
    return e.friendly;
  }

  Future<void> _find() async {
    final typed = _phone.text.trim();
    if (typed.isEmpty || _finding) return;
    _rest.requestFocus();
    setState(() {
      _finding = true;
      _phoneError = null;
    });
    try {
      final caller = await ref.read(phoneOrdersRepoProvider).lookup(typed);
      // The number was edited while we asked: that answer is about someone else.
      if (!mounted || _phone.text.trim() != typed) return;
      setState(() {
        _caller = caller;
        // Shown back as the server read it, so a wrong digit is seen now.
        _phone.text = caller.phone;
        _name.text = caller.name ?? '';
      });
    } catch (e) {
      if (mounted) setState(() => _phoneError = _say(e));
    } finally {
      if (mounted) setState(() => _finding = false);
    }
  }

  Future<void> _pickShop() async {
    _rest.requestFocus();
    final shop = await showModalBottomSheet<DeskShop>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => FractionallySizedBox(heightFactor: 0.85, child: _ShopPicker(shops: widget.desk.shops)),
    );
    if (shop == null || !mounted || shop.slug == _shop?.slug) return;
    setState(() {
      _shop = shop;
      _qty.clear();
    });
    await _loadMenu();
  }

  Future<void> _loadMenu() async {
    final shop = _shop!;
    setState(() {
      _menu = null;
      _menuError = null;
      _loadingMenu = true;
    });
    try {
      final menu = await ref.read(phoneOrdersRepoProvider).menu(shop.slug);
      if (!mounted || _shop?.slug != shop.slug) return;
      setState(() {
        _menu = menu;
        _loadingMenu = false;
        _qty.removeWhere((id, _) => !menu.items.any((d) => d.id == id));
      });
    } catch (e) {
      if (!mounted || _shop?.slug != shop.slug) return;
      setState(() {
        _menuError = _say(e);
        _loadingMenu = false;
      });
    }
  }

  void _setQty(String id, int n) => setState(() => n <= 0 ? _qty.remove(id) : _qty[id] = n);

  Future<void> _pickDishes() {
    _rest.requestFocus();
    return showDishPicker(context, shopName: _shop!.name, dishes: _menu!.items, initial: _qty, onQty: _setQty);
  }

  /// What is still missing, in the order the page asks for it.
  String? get _missing {
    if (_caller == null) return "Find the customer's number first.";
    if (_caller!.stopped) return "This customer's account is stopped, so the order can't be placed.";
    if (_shop == null) return 'Pick a shop.';
    if (_menu == null) return 'Wait for the menu to load.';
    if (!_menu!.open) return '${_shop!.name} is closed right now.';
    if (_lines.isEmpty) return 'Add at least one dish.';
    final rules = widget.desk.rules;
    if (rules.belowMinimum(_subtotal)) {
      return 'Orders start at ${rupees(rules.minOrder)} of food. Add ${rupees(rules.minOrder - _subtotal)} more.';
    }
    if (_address.text.trim().isEmpty) return 'Take the delivery address.';
    if (_pin == null) return "Tap the map to put the pin on the customer's door.";
    return null;
  }

  Future<void> _place() async {
    if (_placing) return;
    final missing = _missing;
    if (missing != null) {
      setState(() => _error = missing);
      return;
    }
    final draft = PhoneOrderDraft(
      phone: _caller!.phone,
      customerName: _name.text.trim(),
      shop: _shop!.slug,
      lines: {for (final l in _lines) l.dish.id: l.qty},
      address: _address.text.trim(),
      lat: _pin!.latitude,
      lng: _pin!.longitude,
      note: _note.text.trim(),
    );
    final body = '${draft.toJson()}';
    if (_sent?.body != body) _sent = (body: body, id: const Uuid().v4());
    setState(() {
      _placing = true;
      _error = null;
    });
    try {
      final placed = await ref.read(phoneOrdersRepoProvider).place(draft, clientActionId: _sent!.id);
      if (!mounted) return;
      ref.invalidate(orderListProvider);
      setState(() => _placed = placed);
    } catch (e) {
      if (!mounted) return;
      final unsure = e is ApiException && (e.code == 'network' || e.status >= 500);
      setState(
        () => _error = unsure
            ? "No answer from the server, so the order may or may not be in. Tap Place order again without changing anything: it won't be placed twice."
            : _say(e),
      );
      // Sold out or just closed: show the menu as it is now.
      if (e is ApiException &&
          const {
            'invalid_items',
            'item_not_now',
            'out_of_stock',
            'needs_options',
            'restaurant_closed',
          }.contains(e.code)) {
        await _loadMenu();
      }
    } finally {
      if (mounted) setState(() => _placing = false);
    }
  }

  void _another() {
    for (final t in [_phone, _name, _address, _note]) {
      t.clear();
    }
    setState(() {
      _caller = null;
      _shop = null;
      _menu = null;
      _pin = null;
      _qty.clear();
      _placed = null;
      _sent = null;
      _error = null;
      _phoneError = null;
      _menuError = null;
      _loadingMenu = false;
    });
  }

  Future<void> _confirmLeave() async {
    final leave = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('Leave this order?'),
        content: const Text('It has not been placed. What you typed will be lost.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('Keep editing')),
          TextButton(
            key: const Key('leave-order'),
            onPressed: () => Navigator.pop(d, true),
            child: const Text('Leave'),
          ),
        ],
      ),
    );
    if (leave == true && mounted) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final placed = _placed;
    if (placed != null) return _Placed(order: placed, phone: _caller!.phone, onAnother: _another);

    final c = context.colors;
    final rules = widget.desk.rules;
    final bill = rules.bill(_subtotal);
    final ready = widget.desk.ready;
    return PopScope(
      canPop: !_started && !_placing,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop && !_placing) _confirmLeave();
      },
      child: Scaffold(
        appBar: AppBar(title: const Text('Take a phone order')),
        body: Focus(
          focusNode: _rest,
          child: ListView(
            key: const Key('new-order-list'),
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
            children: [
              if (!ready)
                const _Notice(
                  "Phone orders can't be saved yet: the database needs an update. Tell an admin.",
                  bad: true,
                ),
              if (!rules.acceptingOrders)
                const _Notice(
                  'The customer app is paused for new orders. You can still place this one; check with the shop first.',
                ),
              _Section(n: 1, title: 'Customer', children: _customer(c)),
              _Section(n: 2, title: 'Shop', children: _shopStep(c)),
              _Section(n: 3, title: 'What they want', children: _dishes(c)),
              _Section(
                n: 4,
                title: 'Where it goes',
                children: [
                  TextField(
                    key: const Key('new-order-address'),
                    controller: _address,
                    minLines: 2,
                    maxLines: 4,
                    maxLength: 500,
                    textCapitalization: TextCapitalization.sentences,
                    onChanged: (_) => setState(() {}),
                    decoration: const InputDecoration(
                      labelText: 'Delivery address',
                      hintText: 'House or shop, street, landmark, area',
                      counterText: '',
                    ),
                  ),
                  const SizedBox(height: 12),
                  MapPinPicker(
                    key: const Key('new-order-map'),
                    pin: _pin,
                    icon: Icons.home_rounded,
                    label: 'Customer',
                    areaKm: rules.deliveryRadiusKm,
                    onPin: (at) {
                      _rest.requestFocus();
                      setState(() {
                        _pin = at;
                        _error = null;
                      });
                    },
                  ),
                  _Line(
                    icon: _pin == null ? Icons.touch_app_outlined : Icons.check_circle,
                    color: _pin == null ? c.accent : c.green,
                    text: _pin == null
                        ? "Tap the map on the customer's door. Ask for a landmark near them."
                        : 'Pinned. The rider goes to this spot. Tap again to move it.',
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    key: const Key('new-order-note'),
                    controller: _note,
                    maxLength: 300,
                    textCapitalization: TextCapitalization.sentences,
                    decoration: const InputDecoration(
                      labelText: 'Note for the shop or rider (optional)',
                      hintText: 'Less spicy, call on arrival',
                      counterText: '',
                    ),
                  ),
                ],
              ),
              if (_lines.isNotEmpty)
                _Section(
                  n: 5,
                  title: 'Read it back',
                  children: [
                    _BillRow('Items', rupees(bill.subtotal)),
                    _BillRow('Delivery', bill.delivery == 0 ? 'Free' : rupees(bill.delivery)),
                    _BillRow('Taxes', rupees(bill.taxes)),
                    Divider(height: 18, color: c.line),
                    _BillRow('Cash to collect', rupees(bill.total), bold: true),
                    if (rules.belowMinimum(bill.subtotal))
                      Padding(
                        padding: const EdgeInsets.only(top: 8),
                        child: Text(
                          'Orders start at ${rupees(rules.minOrder)} of food, the same as in the customer app. '
                          'Add ${rupees(rules.minOrder - bill.subtotal)} more to place this one.',
                          style: TextStyle(fontSize: 13, color: c.amberText),
                        ),
                      ),
                  ],
                ),
            ],
          ),
        ),
        bottomNavigationBar: _PlaceBar(
          total: bill.total,
          error: _error,
          busy: _placing,
          onPlace: ready ? _place : null,
        ),
      ),
    );
  }

  List<Widget> _customer(AppColors c) {
    final caller = _caller;
    return [
      Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: TextField(
              key: const Key('new-order-phone'),
              controller: _phone,
              keyboardType: TextInputType.phone,
              textInputAction: TextInputAction.search,
              inputFormatters: [
                FilteringTextInputFormatter.allow(RegExp(r'[0-9+ \-]')),
                LengthLimitingTextInputFormatter(18),
              ],
              onSubmitted: (_) => _find(),
              onChanged: (_) => setState(() {
                _caller = null;
                _phoneError = null;
              }),
              decoration: InputDecoration(
                labelText: 'Mobile number',
                hintText: '98765 43210',
                errorText: _phoneError,
                errorMaxLines: 3,
              ),
            ),
          ),
          const SizedBox(width: 8),
          SizedBox(
            height: 52,
            child: OutlinedButton(
              key: const Key('new-order-find'),
              onPressed: _finding || _phone.text.trim().isEmpty ? null : _find,
              child: _finding
                  ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2.2))
                  : const Text('Find'),
            ),
          ),
        ],
      ),
      if (caller != null) ...[
        const SizedBox(height: 10),
        _Line(
          icon: caller.stopped ? Icons.block : (caller.known ? Icons.check_circle : Icons.person_add_alt_1),
          color: caller.stopped ? c.deal : c.green,
          text: caller.stopped
              ? 'Deligro has stopped this account from ordering.'
              : caller.known
              ? (caller.name == null ? 'Existing customer, no name saved.' : 'Existing customer: ${caller.name}')
              : 'New customer. Placing the order makes their account, so they can sign in with this number and track it.',
        ),
        if (caller.isStaff)
          _Line(
            icon: Icons.info_outline,
            color: c.amberText,
            text: 'This number belongs to a staff, shop or rider account.',
          ),
        if (caller.name == null) ...[
          const SizedBox(height: 10),
          TextField(
            key: const Key('new-order-name'),
            controller: _name,
            maxLength: 80,
            textCapitalization: TextCapitalization.words,
            decoration: const InputDecoration(labelText: 'Name (optional)', counterText: ''),
          ),
        ],
      ],
    ];
  }

  List<Widget> _shopStep(AppColors c) => [
    Material(
      color: c.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(radiusBlock),
        side: BorderSide(color: c.line),
      ),
      clipBehavior: Clip.antiAlias,
      child: ListTile(
        key: const Key('new-order-shop'),
        leading: Icon(Icons.storefront_outlined, color: c.accent),
        title: Text(
          _shop?.name ?? 'Pick a shop',
          style: TextStyle(fontWeight: FontWeight.w700, color: _shop == null ? c.muted : c.ink),
        ),
        trailing: Icon(Icons.expand_more_rounded, color: c.muted),
        onTap: _pickShop,
      ),
    ),
    if (_menu?.open == false)
      _Line(
        icon: Icons.schedule,
        color: c.deal,
        text: "Closed right now, so it can't take this order. Offer another shop.",
      ),
  ];

  List<Widget> _dishes(AppColors c) {
    if (_shop == null) return [Text('Pick a shop to see its menu.', style: TextStyle(color: c.muted))];
    if (_loadingMenu) {
      return const [
        Center(
          child: Padding(
            padding: EdgeInsets.all(8),
            child: SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.4)),
          ),
        ),
      ];
    }
    if (_menu == null) {
      return [
        Text(_menuError ?? "Couldn't load the menu.", style: TextStyle(color: c.ink)),
        const SizedBox(height: 8),
        OutlinedButton(onPressed: _loadMenu, child: const Text('Retry')),
      ];
    }
    return [
      for (final l in _lines) DishRow(dish: l.dish, qty: l.qty, onQty: (n) => _setQty(l.dish.id, n)),
      if (_lines.isNotEmpty) const SizedBox(height: 6),
      SizedBox(
        width: double.infinity,
        child: OutlinedButton.icon(
          key: const Key('new-order-dishes'),
          onPressed: _pickDishes,
          icon: const Icon(Icons.add),
          label: Text(_lines.isEmpty ? 'Add dishes' : 'Add or change dishes'),
        ),
      ),
    ];
  }
}

/// The total and the button, always in reach, with whatever stopped the order.
class _PlaceBar extends StatelessWidget {
  const _PlaceBar({required this.total, required this.error, required this.busy, required this.onPlace});
  final int total;
  final String? error;
  final bool busy;
  final VoidCallback? onPlace;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Padding(
      // Rides above the keyboard: the total is asked for mid-typing.
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: c.surface,
          border: Border(top: BorderSide(color: c.line)),
        ),
        child: SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (error != null)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Semantics(
                      liveRegion: true,
                      child: Text(
                        error!,
                        key: const Key('new-order-error'),
                        style: TextStyle(color: c.deal, fontWeight: FontWeight.w600, fontSize: 13.5),
                      ),
                    ),
                  ),
                FilledButton(
                  key: const Key('new-order-place'),
                  onPressed: busy ? null : onPlace,
                  child: busy
                      ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.4))
                      : Text(total > 0 ? 'Place order · ${rupees(total)}' : 'Place order'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _Placed extends ConsumerWidget {
  const _Placed({required this.order, required this.phone, required this.onAnother});
  final PlacedOrder order;
  final String phone;
  final VoidCallback onAnother;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final canOpen = ref.watch(managerMeProvider).value?.can('manager.orders.view') ?? false;
    return Scaffold(
      appBar: AppBar(title: const Text('Order placed')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(24, 32, 24, 24),
        children: [
          Icon(Icons.check_circle, size: 64, color: c.green),
          const SizedBox(height: 14),
          Text(
            order.code,
            textAlign: TextAlign.center,
            style: dataStyle(context, size: 26, weight: FontWeight.w700),
          ),
          const SizedBox(height: 8),
          Text(
            'Read the number back to the customer. They pay ${rupees(order.total)} in cash at the door.',
            textAlign: TextAlign.center,
            style: TextStyle(fontSize: 15, color: c.ink),
          ),
          const SizedBox(height: 16),
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(color: c.greenSoft, borderRadius: BorderRadius.circular(radiusBlock)),
            child: Text(
              order.customerCreated
                  ? 'We made an account for $phone. If they sign in to the Deligro app with this number, they can see and track this order.'
                  : 'The order is in the Deligro app of $phone, where they can see and track it.',
              textAlign: TextAlign.center,
              style: TextStyle(color: c.ink),
            ),
          ),
          const SizedBox(height: 28),
          if (canOpen) ...[
            FilledButton(
              key: const Key('open-placed-order'),
              onPressed: () => context.pushReplacement('/orders/${order.id}'),
              child: const Text('Open order and assign rider'),
            ),
            const SizedBox(height: 10),
          ],
          OutlinedButton(
            key: const Key('another-order'),
            onPressed: onAnother,
            child: const Text('Take another order'),
          ),
        ],
      ),
    );
  }
}

class _ShopPicker extends StatefulWidget {
  const _ShopPicker({required this.shops});
  final List<DeskShop> shops;

  @override
  State<_ShopPicker> createState() => _ShopPickerState();
}

class _ShopPickerState extends State<_ShopPicker> {
  String _q = '';

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final q = _q.trim().toLowerCase();
    final shown = [
      for (final s in widget.shops)
        if (s.name.toLowerCase().contains(q)) s,
    ];
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
            child: TextField(
              key: const Key('shop-search'),
              onChanged: (v) => setState(() => _q = v),
              decoration: const InputDecoration(
                isDense: true,
                prefixIcon: Icon(Icons.search),
                hintText: 'Search shops',
              ),
            ),
          ),
          Expanded(
            child: shown.isEmpty
                ? EmptyLine(q.isEmpty ? 'No shops in your zones yet.' : 'No shop matches that.')
                : ListView.builder(
                    itemCount: shown.length,
                    itemBuilder: (_, i) => ListTile(
                      key: Key('shop-${shown[i].slug}'),
                      // Listed, not hidden: "closed" is the answer the caller needs.
                      enabled: shown[i].open,
                      title: Text(shown[i].name, style: const TextStyle(fontWeight: FontWeight.w700)),
                      trailing: shown[i].open ? null : Text('Closed', style: TextStyle(color: c.muted)),
                      onTap: () => Navigator.of(context).pop(shown[i]),
                    ),
                  ),
          ),
        ],
      ),
    );
  }
}

class _Section extends StatelessWidget {
  const _Section({required this.n, required this.title, required this.children});
  final int n;
  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 18),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('$n. $title', style: Theme.of(context).textTheme.titleMedium),
        const SizedBox(height: 10),
        ...children,
      ],
    ),
  );
}

class _Line extends StatelessWidget {
  const _Line({required this.icon, required this.color, required this.text});
  final IconData icon;
  final Color color;
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 6),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 18, color: color),
        const SizedBox(width: 8),
        Expanded(
          child: Text(text, style: TextStyle(fontSize: 14, color: context.colors.ink)),
        ),
      ],
    ),
  );
}

class _Notice extends StatelessWidget {
  const _Notice(this.text, {this.bad = false});
  final String text;
  final bool bad;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      margin: const EdgeInsets.only(top: 8),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: bad ? c.dealSoft : c.accentSoft,
        borderRadius: BorderRadius.circular(radiusBlock),
      ),
      child: Text(text, style: TextStyle(color: c.ink)),
    );
  }
}

class _BillRow extends StatelessWidget {
  const _BillRow(this.label, this.value, {this.bold = false});
  final String label;
  final String value;
  final bool bold;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(
        children: [
          Expanded(
            child: Text(
              label,
              style: TextStyle(color: bold ? c.ink : c.muted, fontWeight: bold ? FontWeight.w800 : FontWeight.w500),
            ),
          ),
          Text(
            value,
            style: dataStyle(context, size: bold ? 17 : 14, weight: bold ? FontWeight.w700 : FontWeight.w500),
          ),
        ],
      ),
    );
  }
}
