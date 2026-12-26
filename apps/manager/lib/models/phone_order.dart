import 'json_util.dart';

/// Taking an order for a customer who rang: `/api/manager/phone-orders*`.

/// A shop in this manager's zones, open or not.
class DeskShop {
  const DeskShop({required this.slug, required this.name, required this.open});
  final String slug;
  final String name;
  final bool open;

  factory DeskShop.fromJson(Map<String, dynamic> j) =>
      DeskShop(slug: jStrOr(j['slug']), name: jStrOr(j['name']), open: jBool(j['open']));
}

/// The live fee and tax settings. The server prices the order; these only let
/// the manager answer "how much is that?" while the customer is on the line.
class BillRules {
  const BillRules({
    required this.deliveryFee,
    required this.taxRate,
    required this.freeDeliveryThreshold,
    required this.minOrder,
    required this.acceptingOrders,
    this.deliveryRadiusKm = 0,
  });
  final int deliveryFee;
  final double taxRate;
  final int freeDeliveryThreshold;
  final int minOrder;
  final bool acceptingOrders;

  /// Around Bemetara; 0 is no limit. Drawn on the map; the server decides.
  final double deliveryRadiusKm;

  bool belowMinimum(int subtotal) => minOrder > 0 && subtotal < minOrder;

  factory BillRules.fromJson(Map<String, dynamic> j) => BillRules(
    deliveryFee: jInt(j['deliveryFee']),
    taxRate: jDouble(j['taxRate']),
    freeDeliveryThreshold: jInt(j['freeDeliveryThreshold']),
    minOrder: jInt(j['minOrder']),
    acceptingOrders: j['acceptingOrders'] != false,
    deliveryRadiusKm: jDouble(j['deliveryRadiusKm']),
  );

  /// The website's `computeChargesWith` (src/lib/pricing.ts), without a tip.
  Bill bill(int subtotal) {
    final free = freeDeliveryThreshold > 0 && subtotal >= freeDeliveryThreshold;
    return Bill(
      subtotal: subtotal,
      delivery: subtotal > 0 && !free ? deliveryFee : 0,
      taxes: (subtotal * taxRate).round(),
    );
  }
}

class Bill {
  const Bill({required this.subtotal, required this.delivery, required this.taxes});
  final int subtotal;
  final int delivery;
  final int taxes;
  int get total => subtotal + delivery + taxes;
}

class PhoneDesk {
  const PhoneDesk({required this.ready, required this.shops, required this.rules});

  /// False on a database that can't record who took the order; it is then refused.
  final bool ready;
  final List<DeskShop> shops;
  final BillRules rules;

  factory PhoneDesk.fromJson(Map<String, dynamic> j) => PhoneDesk(
    ready: jBool(j['ready']),
    shops: [for (final s in jMaps(j['shops'])) DeskShop.fromJson(s)],
    rules: BillRules.fromJson(jMap(j['bill']) ?? const {}),
  );
}

/// Who holds the number that was typed.
class Caller {
  const Caller({required this.phone, required this.known, this.name, this.isStaff = false, this.status = 'active'});

  /// `+91…`, as the server read it.
  final String phone;

  /// False when the order will create the customer's account.
  final bool known;
  final String? name;
  final bool isStaff;
  final String status;

  bool get stopped => status != 'active';

  factory Caller.fromJson(Map<String, dynamic> j) {
    final e = jMap(j['existing']);
    return Caller(
      phone: jStrOr(j['phone']),
      known: e != null,
      name: jStr(e?['name']),
      isStaff: jBool(e?['isStaff']),
      status: jStrOr(e?['status'], 'active'),
    );
  }
}

class DeskDish {
  const DeskDish({
    required this.id,
    required this.name,
    required this.price,
    required this.category,
    required this.veg,
    this.refusal,
  });
  final String id;
  final String name;
  final int price;
  final String category;
  final bool veg;

  /// Why it can't be added right now, or null.
  final String? refusal;

  String? get refusalText => switch (refusal) {
    null => null,
    'needs_options' => 'Has sizes or add-ons. Order it in the customer app',
    'item_not_now' => 'Not served at this time',
    'out_of_stock' => 'Out of stock',
    _ => "Can't be ordered right now",
  };

  factory DeskDish.fromJson(Map<String, dynamic> j) => DeskDish(
    id: jStrOr(j['id']),
    name: jStrOr(j['name']),
    price: jInt(j['price']),
    category: jStrOr(j['category'], 'Menu'),
    veg: jBool(j['veg']),
    refusal: jStr(j['refusal']),
  );
}

class DeskMenu {
  const DeskMenu({required this.open, required this.items});
  final bool open;
  final List<DeskDish> items;

  factory DeskMenu.fromJson(Map<String, dynamic> j) =>
      DeskMenu(open: jBool(j['open']), items: [for (final i in jMaps(j['items'])) DeskDish.fromJson(i)]);
}

/// One order as typed. It carries no amount: the server prices it.
class PhoneOrderDraft {
  const PhoneOrderDraft({
    required this.phone,
    required this.shop,
    required this.lines,
    required this.address,
    required this.lat,
    required this.lng,
    this.customerName = '',
    this.note = '',
  });
  final String phone;
  final String shop;
  final Map<String, int> lines;
  final String address;

  /// The customer's door on the map: where the rider goes.
  final double lat;
  final double lng;
  final String customerName;
  final String note;

  Map<String, dynamic> toJson() => {
    'phone': phone,
    'shop': shop,
    'lines': [
      for (final e in lines.entries) {'itemId': e.key, 'qty': e.value},
    ],
    'address': address,
    'pin': {'lat': lat, 'lng': lng},
    if (customerName.isNotEmpty) 'customerName': customerName,
    if (note.isNotEmpty) 'note': note,
  };
}

class PlacedOrder {
  const PlacedOrder({required this.id, required this.code, required this.total, required this.customerCreated});
  final String id;
  final String code;
  final int total;
  final bool customerCreated;

  factory PlacedOrder.fromJson(Map<String, dynamic> j) => PlacedOrder(
    id: jStrOr(j['id']),
    code: jStrOr(j['code']),
    total: jInt(j['total']),
    customerCreated: jBool(j['customerCreated']),
  );
}
