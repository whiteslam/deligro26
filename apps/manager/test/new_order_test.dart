// Taking an order for a customer on the phone.
import 'package:deligro_manager/core/api.dart';
import 'package:deligro_manager/data/phone_orders_repository.dart';
import 'package:deligro_manager/features/orders/new_order_screen.dart';
import 'package:deligro_manager/features/orders/order_mini_map.dart' show mapTilesEnabledProvider;
import 'package:deligro_manager/features/orders/orders_screen.dart';
import 'package:deligro_manager/features/shell/nav.dart';
import 'package:deligro_manager/models/manager_me.dart';
import 'package:deligro_manager/models/phone_order.dart';
import 'package:deligro_manager/state/providers.dart';
import 'package:deligro_manager/state/session.dart';
import 'package:deligro_manager/features/vendors/onboard/map_pin_picker.dart';
import 'package:deligro_manager/widgets/zone_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'auth_test.dart' show meJson;
import 'fakes/fake_orders_repository.dart';
import 'helpers.dart';

class FakePhoneOrders implements PhoneOrdersRepository {
  bool shopOpen = true;
  bool ready = true;
  int minOrder = 100;
  Map<String, dynamic>? existing = {'name': 'Neha', 'isStaff': false, 'status': 'active'};
  final placeErrors = <ApiException>[];
  final placed = <({Map<String, dynamic> body, String id})>[];
  int menuCalls = 0;

  @override
  Future<PhoneDesk> desk() async => PhoneDesk.fromJson({
    'ready': ready,
    'shops': [
      {'slug': 'spice-hub', 'name': 'Spice Hub', 'open': true},
      {'slug': 'shut', 'name': 'Shut Kitchen', 'open': false},
    ],
    'bill': {
      'deliveryFee': 30,
      'taxRate': 0.05,
      'freeDeliveryThreshold': 500,
      'minOrder': minOrder,
      'deliveryRadiusKm': 8,
      'acceptingOrders': true,
    },
  });

  @override
  Future<Caller> lookup(String phone) async => Caller.fromJson({'phone': '+919876543210', 'existing': existing});

  @override
  Future<DeskMenu> menu(String shop) async {
    menuCalls++;
    return DeskMenu.fromJson({
      'open': shopOpen,
      'items': [
        {'id': 'd1', 'name': 'Paneer Thali', 'price': 120, 'category': 'Thali', 'veg': true, 'refusal': null},
        {'id': 'd2', 'name': 'Pizza', 'price': 200, 'category': 'Pizza', 'veg': true, 'refusal': 'needs_options'},
      ],
    });
  }

  @override
  Future<PlacedOrder> place(PhoneOrderDraft draft, {required String clientActionId}) async {
    placed.add((body: draft.toJson(), id: clientActionId));
    if (placeErrors.isNotEmpty) throw placeErrors.removeAt(0);
    return PlacedOrder.fromJson({'id': 'o-1', 'code': '#AB12CD34', 'total': 282, 'customerCreated': existing == null});
  }
}

class _Me extends ManagerMeNotifier {
  _Me(this.on);
  final bool on;
  @override
  Future<ManagerMe?> build() async => ManagerMe.fromJson({
    ...meJson,
    'permissions': {'manager.orders.view': true, 'manager.phone_orders': on},
  });
}

Future<void> _pump(
  WidgetTester tester,
  Widget screen,
  FakePhoneOrders fake, {
  bool on = true,
  Size size = const Size(390, 1800),
}) async {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    await themed(
      screen,
      overrides: [
        phoneOrdersRepoProvider.overrideWithValue(fake),
        ordersRepoProvider.overrideWithValue(FakeOrdersRepository()),
        managerMeProvider.overrideWith(() => _Me(on)),
        mapTilesEnabledProvider.overrideWithValue(false),
        activeZoneProvider.overrideWithValue(null),
        signedInProvider.overrideWithValue(true),
      ],
    ),
  );
  await tester.pump();
  await tester.pump();
}

Future<void> _tap(WidgetTester tester, String key) async {
  // The last one: a chosen dish is also on the page behind the open picker.
  await tester.tap(find.byKey(Key(key)).last);
  await tester.pumpAndSettle();
}

Future<void> _fill(WidgetTester tester, {int qty = 2, String address = '12 Main Road, near the temple', bool pin = true}) async {
  await tester.enterText(find.byKey(const Key('new-order-phone')), '98765 43210');
  await tester.pump();
  await _tap(tester, 'new-order-find');
  await _tap(tester, 'new-order-shop');
  await _tap(tester, 'shop-spice-hub');
  await _tap(tester, 'new-order-dishes');
  for (var i = 0; i < qty; i++) {
    await _tap(tester, 'add-d1');
  }
  await _tap(tester, 'dishes-done');
  await tester.enterText(find.byKey(const Key('new-order-address')), address);
  await tester.pump();
  if (pin) await _tapMap(tester);
}

/// The map waits to see whether a tap is the first of two.
Future<void> _tapMap(WidgetTester tester) async {
  await tester.tap(find.byKey(const Key('new-order-map')));
  await tester.pump(const Duration(milliseconds: 400));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('an order is placed for the number, and says the customer can track it', (tester) async {
    final fake = FakePhoneOrders();
    await _pump(tester, const NewOrderScreen(), fake);
    await _fill(tester);
    expect(find.text('Existing customer: Neha'), findsOneWidget);
    // 2 × 120, 30 delivery, 5% tax.
    expect(find.text('Place order · ₹282'), findsOneWidget);
    await _tap(tester, 'new-order-place');
    final sent = fake.placed.single.body;
    expect(sent['phone'], '+919876543210');
    expect(sent['shop'], 'spice-hub');
    expect(sent['lines'], [
      {'itemId': 'd1', 'qty': 2},
    ]);
    expect(sent['address'], '12 Main Road, near the temple');
    final pin = sent['pin'] as Map;
    expect(pin['lat'], closeTo(21.7152, .01), reason: 'the middle of the map is the town');
    expect(pin['lng'], closeTo(81.5339, .01));
    expect(sent.keys.any((k) => k.contains('total') || k.contains('price')), isFalse, reason: 'the server prices it');
    expect(find.text('#AB12CD34'), findsOneWidget);
    expect(find.textContaining('can see and track it'), findsOneWidget);
    expect(find.text('Open order and assign rider'), findsOneWidget);
    await _tap(tester, 'another-order');
    expect(tester.widget<TextField>(find.byKey(const Key('new-order-phone'))).controller!.text, isEmpty);
    expect(find.text('Pick a shop'), findsOneWidget);
  });

  testWidgets('closing a picker does not bring the keyboard back', (tester) async {
    await _pump(tester, const NewOrderScreen(), FakePhoneOrders());
    await _tap(tester, 'new-order-phone');
    expect(tester.testTextInput.isVisible, isTrue);
    await _tap(tester, 'new-order-shop');
    await _tap(tester, 'shop-spice-hub');
    expect(tester.testTextInput.isVisible, isFalse);
  });

  testWidgets('a new number says an account will be made', (tester) async {
    final fake = FakePhoneOrders()..existing = null;
    await _pump(tester, const NewOrderScreen(), fake);
    await _fill(tester);
    expect(find.textContaining('New customer.'), findsOneWidget);
    await tester.enterText(find.byKey(const Key('new-order-name')), 'Ravi');
    await _tap(tester, 'new-order-place');
    expect(fake.placed.single.body['customerName'], 'Ravi');
    expect(find.textContaining('We made an account'), findsOneWidget);
  });

  testWidgets('a lost answer is retried under the same id; a changed order gets a new one', (tester) async {
    final fake = FakePhoneOrders()..placeErrors.addAll([ApiException(0, 'network'), ApiException(0, 'network')]);
    await _pump(tester, const NewOrderScreen(), fake);
    await _fill(tester);
    await _tap(tester, 'new-order-place');
    expect(find.textContaining("won't be placed twice"), findsOneWidget);
    await _tap(tester, 'new-order-place');
    expect(fake.placed[1].id, fake.placed[0].id);
    await _tap(tester, 'add-d1');
    await _tap(tester, 'new-order-place');
    expect(fake.placed[2].id, isNot(fake.placed[0].id));
    expect(find.text('#AB12CD34'), findsOneWidget);
  });

  testWidgets("a refusal shows the server's words and reloads the menu", (tester) async {
    final fake = FakePhoneOrders()
      ..placeErrors.add(ApiException(409, 'out_of_stock', message: "A dish doesn't have enough stock left."));
    await _pump(tester, const NewOrderScreen(), fake);
    await _fill(tester);
    await _tap(tester, 'new-order-place');
    expect(find.text("A dish doesn't have enough stock left."), findsOneWidget);
    expect(fake.menuCalls, 2);
  });

  testWidgets('what is missing is said, and nothing is sent', (tester) async {
    final fake = FakePhoneOrders();
    await _pump(tester, const NewOrderScreen(), fake);
    await _tap(tester, 'new-order-place');
    expect(find.text("Find the customer's number first."), findsOneWidget);
    await _fill(tester, address: '  ');
    await _tap(tester, 'new-order-place');
    expect(find.text('Take the delivery address.'), findsOneWidget);
    // Editing the number drops the customer that was found.
    await tester.enterText(find.byKey(const Key('new-order-phone')), '98765 43211');
    await tester.pump();
    await _tap(tester, 'new-order-place');
    expect(find.text("Find the customer's number first."), findsOneWidget);
    expect(fake.placed, isEmpty);
  });

  testWidgets('no pin or too little food is refused here, as the server would', (tester) async {
    final fake = FakePhoneOrders()..minOrder = 200;
    await _pump(tester, const NewOrderScreen(), fake);
    await _fill(tester, qty: 1, pin: false);
    expect(find.textContaining('Orders start at ₹200 of food, the same as in the customer app. Add ₹80 more'), findsOneWidget);
    await _tap(tester, 'new-order-place');
    expect(find.text('Orders start at ₹200 of food. Add ₹80 more.'), findsOneWidget);
    await _tap(tester, 'add-d1');
    await _tap(tester, 'new-order-place');
    expect(find.text("Tap the map to put the pin on the customer's door."), findsOneWidget);
    expect(fake.placed, isEmpty);
    await _tapMap(tester);
    expect(find.textContaining('Pinned.'), findsOneWidget);
    await _tap(tester, 'new-order-place');
    expect(fake.placed, hasLength(1));
    await _tap(tester, 'another-order');
    expect(tester.widget<MapPinPicker>(find.byType(MapPinPicker)).pin, isNull, reason: 'the last pin is not reused');
  });

  testWidgets('a stopped customer, a closed shop and a dish with sizes are refused here', (tester) async {
    final fake = FakePhoneOrders()..shopOpen = false;
    await _pump(tester, const NewOrderScreen(), fake);
    await _tap(tester, 'new-order-shop');
    await _tap(tester, 'shop-shut');
    expect(find.byKey(const Key('shop-shut')), findsOneWidget, reason: 'a closed shop cannot be picked');
    await _tap(tester, 'shop-spice-hub');
    expect(find.textContaining('Closed right now'), findsOneWidget);
    await _tap(tester, 'new-order-dishes');
    expect(find.byKey(const Key('add-d2')), findsNothing);
    expect(find.textContaining('Has sizes or add-ons'), findsOneWidget);
    await _tap(tester, 'dishes-done');
    fake.existing = {'name': 'Neha', 'isStaff': false, 'status': 'suspended'};
    await tester.enterText(find.byKey(const Key('new-order-phone')), '9876543210');
    await tester.pump();
    await _tap(tester, 'new-order-find');
    await _tap(tester, 'new-order-place');
    expect(find.textContaining("account is stopped"), findsOneWidget);
    expect(fake.placed, isEmpty);
  });

  testWidgets('it fits a small phone with large text', (tester) async {
    tester.platformDispatcher.textScaleFactorTestValue = 1.5;
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    await _pump(tester, const NewOrderScreen(), FakePhoneOrders(), size: const Size(320, 640));
    await tester.drag(find.byKey(const Key('new-order-list')), const Offset(0, -900));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });

  testWidgets('the Orders button follows the phone-orders switch', (tester) async {
    await _pump(tester, const OrdersScreen(), FakePhoneOrders());
    expect(find.byKey(const Key('orders-new')), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    await _pump(tester, const OrdersScreen(), FakePhoneOrders(), on: false);
    expect(find.byKey(const Key('orders-new')), findsNothing);
    expect(permissionFor(newOrderPath), 'manager.phone_orders');
  });
}
