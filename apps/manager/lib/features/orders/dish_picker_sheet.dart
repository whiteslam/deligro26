import 'package:flutter/material.dart';

import '../../core/format.dart';
import '../../models/phone_order.dart';
import '../../theme/app_theme.dart';
import '../../widgets/async_view.dart';

/// The most of one dish on one order (the server's own limit).
const maxDishQty = 50;

/// The shop's dishes, searchable, each with its own − n +. Changes apply as they
/// are tapped, so closing the sheet any way keeps them.
Future<void> showDishPicker(
  BuildContext context, {
  required String shopName,
  required List<DeskDish> dishes,
  required Map<String, int> initial,
  required void Function(String id, int qty) onQty,
}) => showModalBottomSheet<void>(
  context: context,
  isScrollControlled: true,
  useSafeArea: true,
  builder: (_) => FractionallySizedBox(
    heightFactor: 0.92,
    child: _DishPicker(shopName: shopName, dishes: dishes, initial: initial, onQty: onQty),
  ),
);

class _DishPicker extends StatefulWidget {
  const _DishPicker({required this.shopName, required this.dishes, required this.initial, required this.onQty});
  final String shopName;
  final List<DeskDish> dishes;
  final Map<String, int> initial;
  final void Function(String id, int qty) onQty;

  @override
  State<_DishPicker> createState() => _DishPickerState();
}

class _DishPickerState extends State<_DishPicker> {
  late final Map<String, int> _qty = {...widget.initial};
  String _q = '';

  void _set(String id, int n) {
    setState(() => n <= 0 ? _qty.remove(id) : _qty[id] = n);
    widget.onQty(id, n);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final q = _q.trim().toLowerCase();
    final shown = q.isEmpty
        ? widget.dishes
        : widget.dishes.where((d) => d.name.toLowerCase().contains(q) || d.category.toLowerCase().contains(q)).toList();
    final count = _qty.values.fold(0, (a, b) => a + b);
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 10),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(widget.shopName, style: Theme.of(context).textTheme.titleLarge),
                const SizedBox(height: 10),
                TextField(
                  key: const Key('dish-search'),
                  onChanged: (v) => setState(() => _q = v),
                  decoration: InputDecoration(
                    isDense: true,
                    prefixIcon: const Icon(Icons.search),
                    hintText: 'Search ${widget.dishes.length} dishes',
                  ),
                ),
              ],
            ),
          ),
          Expanded(
            child: shown.isEmpty
                ? EmptyLine(q.isEmpty ? 'This shop has nothing on its menu right now.' : 'No dish matches that.')
                : ListView.separated(
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    itemCount: shown.length,
                    separatorBuilder: (_, _) => Divider(height: 1, color: c.line),
                    itemBuilder: (_, i) =>
                        DishRow(dish: shown[i], qty: _qty[shown[i].id] ?? 0, onQty: (n) => _set(shown[i].id, n)),
                  ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 16),
            child: SizedBox(
              width: double.infinity,
              child: FilledButton(
                key: const Key('dishes-done'),
                onPressed: () => Navigator.of(context).pop(),
                child: Text(count == 0 ? 'Close' : 'Done · $count ${count == 1 ? 'item' : 'items'}'),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// One dish: veg mark, name, price and the stepper, or why it can't be added.
class DishRow extends StatelessWidget {
  const DishRow({super.key, required this.dish, required this.qty, required this.onQty});
  final DeskDish dish;
  final int qty;
  final ValueChanged<int> onQty;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final mark = dish.veg ? c.green : c.deal;
    final refused = dish.refusalText;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Row(
        children: [
          Semantics(
            label: dish.veg ? 'Veg' : 'Non-veg',
            child: Container(
              width: 14,
              height: 14,
              padding: const EdgeInsets.all(2.5),
              decoration: BoxDecoration(
                border: Border.all(color: mark, width: 1.4),
                borderRadius: BorderRadius.circular(3),
              ),
              child: DecoratedBox(
                decoration: BoxDecoration(color: mark, shape: BoxShape.circle),
              ),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  dish.name,
                  style: TextStyle(fontWeight: FontWeight.w700, color: refused == null ? c.ink : c.muted),
                ),
                const SizedBox(height: 2),
                Text('${rupees(dish.price)} · ${dish.category}', style: TextStyle(fontSize: 13, color: c.muted)),
                if (refused != null)
                  Text(
                    refused,
                    style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: c.amberText),
                  ),
              ],
            ),
          ),
          // A dish already on the order can always be taken off it.
          if (refused == null || qty > 0) _Stepper(dish: dish, qty: qty, canAdd: refused == null, onQty: onQty),
        ],
      ),
    );
  }
}

class _Stepper extends StatelessWidget {
  const _Stepper({required this.dish, required this.qty, required this.canAdd, required this.onQty});
  final DeskDish dish;
  final int qty;
  final bool canAdd;
  final ValueChanged<int> onQty;

  @override
  Widget build(BuildContext context) {
    final add = IconButton.filledTonal(
      key: Key('add-${dish.id}'),
      tooltip: 'Add ${dish.name}',
      onPressed: canAdd && qty < maxDishQty ? () => onQty(qty + 1) : null,
      icon: const Icon(Icons.add),
    );
    if (qty == 0) return add;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        IconButton.outlined(
          key: Key('less-${dish.id}'),
          tooltip: 'One less ${dish.name}',
          onPressed: () => onQty(qty - 1),
          icon: const Icon(Icons.remove),
        ),
        SizedBox(
          width: 30,
          child: Text('$qty', textAlign: TextAlign.center, style: dataStyle(context, size: 16)),
        ),
        add,
      ],
    );
  }
}
