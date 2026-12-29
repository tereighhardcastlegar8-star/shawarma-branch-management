import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

class ApiService {
  static const _tokenKey = 'branch_jwt_token';
  static const _branchNameKey = 'branch_name';
  static const _serverUrlKey = 'server_url';
  static const _langKey = 'app_lang';

  String baseUrl = 'http://10.0.2.2:4000';
  String? token;
  String? branchName;

  Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    token = prefs.getString(_tokenKey);
    branchName = prefs.getString(_branchNameKey);
    baseUrl = prefs.getString(_serverUrlKey) ?? 'http://10.0.2.2:4000';
  }

  Future<String> getSavedLang() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_langKey) ?? 'ru';
  }

  Future<void> saveLang(String lang) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_langKey, lang);
  }

  Future<void> login(String serverUrl, String username, String password) async {
    final cleanUrl = serverUrl.trim().replaceAll(RegExp(r'/$'), '');
    final res = await http.post(
      Uri.parse('$cleanUrl/api/auth/branch/login'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'username': username.trim(), 'password': password}),
    );

    final data = jsonDecode(res.body);
    if (res.statusCode != 200) {
      throw Exception(data['error'] ?? 'Login failed');
    }

    token = data['token'];
    branchName = data['branch']['name'];
    baseUrl = cleanUrl;

    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_tokenKey, token!);
    await prefs.setString(_branchNameKey, branchName!);
    await prefs.setString(_serverUrlKey, baseUrl);
  }

  Future<void> logout() async {
    token = null;
    branchName = null;
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_tokenKey);
    await prefs.remove(_branchNameKey);
  }

  Map<String, String> get _headers => {
        'Content-Type': 'application/json',
        if (token != null) 'Authorization': 'Bearer $token',
      };

  Future<List<dynamic>> fetchCatalog() async {
    final res = await http.get(Uri.parse('$baseUrl/api/branch/catalog'), headers: _headers);
    if (res.statusCode != 200) throw Exception('Failed to load catalog');
    return jsonDecode(res.body)['categories'] as List<dynamic>;
  }

  Future<List<dynamic>> fetchMenu() async {
    final res = await http.get(Uri.parse('$baseUrl/api/branch/menu'), headers: _headers);
    if (res.statusCode != 200) throw Exception('Failed to load branch menu');
    return jsonDecode(res.body)['menuItems'] as List<dynamic>;
  }

  Future<List<dynamic>> fetchOrders() async {
    final res = await http.get(Uri.parse('$baseUrl/api/branch/orders'), headers: _headers);
    if (res.statusCode != 200) throw Exception('Failed to load orders');
    return jsonDecode(res.body)['orders'] as List<dynamic>;
  }

  Future<void> submitOrder({
    required List<Map<String, dynamic>> items,
    String? note,
  }) async {
    final res = await http.post(
      Uri.parse('$baseUrl/api/branch/orders'),
      headers: _headers,
      body: jsonEncode({'items': items, if (note != null && note.isNotEmpty) 'note': note}),
    );
    if (res.statusCode != 201) {
      final data = jsonDecode(res.body);
      throw Exception(data['error'] ?? 'Failed to submit order');
    }
  }

  Future<Map<String, dynamic>> fetchTodayCashflow() async {
    final res = await http.get(Uri.parse('$baseUrl/api/branch/cashflow/today'), headers: _headers);
    if (res.statusCode != 200) throw Exception('Failed to check cashflow');
    return jsonDecode(res.body) as Map<String, dynamic>;
  }

  Future<void> submitCashflow({
    required int shiftNumber,
    required double cardAmount,
    required double cashAmount,
    required double cashBeforeShift,
    required double cashAfterShift,
    required double yandexGross,
    required double refundAmount,
    required double expensesAmount,
    String? expenseReason,
    required List<Map<String, dynamic>> saleItems,
  }) async {
    final res = await http.post(
      Uri.parse('$baseUrl/api/branch/cashflow'),
      headers: _headers,
      body: jsonEncode({
        'shiftNumber': shiftNumber,
        'cardAmount': cardAmount,
        'cashAmount': cashAmount,
        'cashBeforeShift': cashBeforeShift,
        'cashAfterShift': cashAfterShift,
        'yandexGross': yandexGross,
        'refundAmount': refundAmount,
        'expensesAmount': expensesAmount,
        if (expenseReason != null && expenseReason.isNotEmpty) 'expenseReason': expenseReason,
        'saleItems': saleItems,
      }),
    );
    final data = jsonDecode(res.body);
    if (res.statusCode != 201) {
      throw Exception(data['code'] ?? data['error'] ?? 'Failed to submit cashflow');
    }
  }

  Future<Map<String, dynamic>> fetchPosOrders(int shiftNumber) async {
    final res = await http.get(
      Uri.parse('$baseUrl/api/branch/pos-orders?shiftNumber=$shiftNumber'),
      headers: _headers,
    );
    if (res.statusCode != 200) throw Exception('Failed to load POS orders');
    return jsonDecode(res.body) as Map<String, dynamic>;
  }

  Future<void> submitPosOrder({
    required int shiftNumber,
    required String paymentMethod,
    double? cashPaid,
    double? cardPaid,
    required List<Map<String, dynamic>> items,
    String? note,
  }) async {
    final res = await http.post(
      Uri.parse('$baseUrl/api/branch/pos-orders'),
      headers: _headers,
      body: jsonEncode({
        'shiftNumber': shiftNumber,
        'paymentMethod': paymentMethod,
        if (cashPaid != null) 'cashPaid': cashPaid,
        if (cardPaid != null) 'cardPaid': cardPaid,
        'items': items,
        if (note != null && note.isNotEmpty) 'note': note,
      }),
    );
    if (res.statusCode != 201) {
      final data = jsonDecode(res.body);
      throw Exception(data['error'] ?? 'Failed to save customer order');
    }
  }

  Future<void> deletePosOrder(String orderId) async {
    final res = await http.delete(
      Uri.parse('$baseUrl/api/branch/pos-orders/$orderId'),
      headers: _headers,
    );
    if (res.statusCode != 200) throw Exception('Failed to delete order');
  }

  Future<Map<String, dynamic>> fetchTodayTasks() async {
    final res = await http.get(
      Uri.parse('$baseUrl/api/branch/tasks/today'),
      headers: _headers,
    );
    if (res.statusCode != 200) throw Exception('Failed to load daily tasks');
    return jsonDecode(res.body);
  }

  Future<void> completeTask(String taskId) async {
    final res = await http.post(
      Uri.parse('$baseUrl/api/branch/tasks/$taskId/complete'),
      headers: _headers,
      body: jsonEncode({}),
    );
    if (res.statusCode != 201 && res.statusCode != 200) {
      final data = jsonDecode(res.body);
      throw Exception(data['error'] ?? 'Failed to complete task');
    }
  }
}
