import '../core/api.dart';
import '../models/json_util.dart';
import '../models/phone_order.dart';

/// The phone-order desk: `/api/manager/phone-orders*`. A refusal is an
/// [ApiException] whose `friendly` is the server's own sentence.
abstract interface class PhoneOrdersRepository {
  Future<PhoneDesk> desk();
  Future<Caller> lookup(String phone);
  Future<DeskMenu> menu(String shop);

  /// Sending the same [clientActionId] again never places a second order.
  Future<PlacedOrder> place(PhoneOrderDraft draft, {required String clientActionId});
}

class ApiPhoneOrdersRepository implements PhoneOrdersRepository {
  ApiPhoneOrdersRepository(this._api);
  final ApiClient _api;
  static const _root = '/api/manager/phone-orders';

  @override
  Future<PhoneDesk> desk() async => PhoneDesk.fromJson(await _api.get(_root));

  @override
  Future<Caller> lookup(String phone) async => Caller.fromJson(await _api.post('$_root/lookup', {'phone': phone}));

  @override
  Future<DeskMenu> menu(String shop) async => DeskMenu.fromJson(await _api.get('$_root/menu', query: {'shop': shop}));

  @override
  Future<PlacedOrder> place(PhoneOrderDraft draft, {required String clientActionId}) async {
    final res = await _api.post(_root, {...draft.toJson(), 'clientActionId': clientActionId});
    return PlacedOrder.fromJson(jMap(res['order']) ?? const {});
  }
}
