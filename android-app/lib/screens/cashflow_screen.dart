import 'package:flutter/material.dart';
import '../api_service.dart';
import '../l10n.dart';

class CashflowScreen extends StatefulWidget {
  final ApiService api;
  final String lang;

  const CashflowScreen({super.key, required this.api, required this.lang});

  @override
  State<CashflowScreen> createState() => _CashflowScreenState();
}

class _CashflowScreenState extends State<CashflowScreen> {
  final _cashBeforeCtrl = TextEditingController(text: '0');
  final _cashSalesCtrl = TextEditingController(text: '0');
  final _cashAfterCtrl = TextEditingController(text: '0');
  final _cardCtrl = TextEditingController(text: '0');
  final _yandexCtrl = TextEditingController(text: '0');
  final _refundCtrl = TextEditingController(text: '0');
  final _expensesCtrl = TextEditingController(text: '0');
  final _reasonCtrl = TextEditingController();

  int _shiftNumber = 1;
  bool _canSubmitShift1 = true;
  bool _canSubmitShift2 = true;
  List<dynamic> _menuItems = [];
  final Map<String, int> _saleQuantities = {};
  Map<String, dynamic> _posSummaryMap = {};

  bool _loading = true;
  bool _submitting = false;

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  void _applyPosSummary(int shift) {
    final pos = _posSummaryMap['$shift'] as Map<String, dynamic>?;
    if (pos == null) return;
    final cardTotal = (pos['cardTotal'] as num?)?.toDouble() ?? 0;
    final yandexGross = (pos['yandexGross'] as num?)?.toDouble() ?? 0;
    final cashTotal = (pos['cashTotal'] as num?)?.toDouble() ?? 0;
    final itemQtys = (pos['itemQuantities'] as Map<String, dynamic>?) ?? {};

    setState(() {
      if (cardTotal > 0) _cardCtrl.text = cardTotal.toStringAsFixed(2);
      if (yandexGross > 0) _yandexCtrl.text = yandexGross.toStringAsFixed(2);
      if (cashTotal > 0) _cashSalesCtrl.text = cashTotal.toStringAsFixed(2);
      _saleQuantities.clear();
      itemQtys.forEach((k, v) {
        _saleQuantities[k] = (v as num).toInt();
      });
    });
  }

  Future<void> _loadData() async {
    setState(() => _loading = true);
    try {
      final results = await Future.wait([
        widget.api.fetchTodayCashflow(),
        widget.api.fetchMenu(),
      ]);
      final todayRes = results[0] as Map<String, dynamic>;
      final menuRes = results[1] as List<dynamic>;

      setState(() {
        _canSubmitShift1 = todayRes['canSubmitShift1'] == true;
        _canSubmitShift2 = todayRes['canSubmitShift2'] == true;
        if (!_canSubmitShift1 && _canSubmitShift2) {
          _shiftNumber = 2;
        }
        _posSummaryMap = (todayRes['posSummary'] as Map<String, dynamic>?) ?? {};
        _menuItems = menuRes;
      });
      _applyPosSummary(_shiftNumber);
    } catch (_) {} finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  bool get _canSubmitCurrent => _shiftNumber == 1 ? _canSubmitShift1 : _canSubmitShift2;

  double get _cashBefore => double.tryParse(_cashBeforeCtrl.text) ?? 0;
  double get _cashSales => double.tryParse(_cashSalesCtrl.text) ?? 0;
  double get _cashAfter => double.tryParse(_cashAfterCtrl.text) ?? 0;
  double get _card => double.tryParse(_cardCtrl.text) ?? 0;
  double get _yandexGross => double.tryParse(_yandexCtrl.text) ?? 0;
  double get _yandexNet => _yandexGross * 0.65;
  double get _refund => double.tryParse(_refundCtrl.text) ?? 0;
  double get _expenses => double.tryParse(_expensesCtrl.text) ?? 0;

  double get _expectedInRegister => _cashBefore + _cashSales - _expenses - _refund;
  double get _cashDelta => _cashAfter - _expectedInRegister;

  double get _menuSalesTotal {
    double sum = 0;
    for (final item in _menuItems) {
      final id = item['id'] as String;
      final qty = _saleQuantities[id] ?? 0;
      if (qty > 0) {
        sum += ((item['price'] as num).toDouble()) * qty;
      }
    }
    return sum;
  }

  double get _grossAll => _card + _cashSales + _yandexGross - _refund;
  double get _total => _card + _cashSales + _yandexNet - _refund;
  double get _net => _total - _expenses;

  String _localizedMenuName(Map<String, dynamic> item) {
    if (widget.lang == 'ar') return item['nameAr'] ?? '';
    if (widget.lang == 'ru') return item['nameRu'] ?? '';
    return item['nameEn'] ?? '';
  }

  Future<void> _submit() async {
    final s = AppStrings(widget.lang);
    if (_expenses > 0 && _reasonCtrl.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(s.get('expenseReasonReq'))));
      return;
    }

    final saleItems = _saleQuantities.entries
        .where((e) => e.value > 0)
        .map((e) => {'menuItemId': e.key, 'quantity': e.value})
        .toList();

    setState(() => _submitting = true);
    try {
      await widget.api.submitCashflow(
        shiftNumber: _shiftNumber,
        cardAmount: _card,
        cashAmount: _cashSales,
        cashBeforeShift: _cashBefore,
        cashAfterShift: _cashAfter,
        yandexGross: _yandexGross,
        refundAmount: _refund,
        expensesAmount: _expenses,
        expenseReason: _reasonCtrl.text.trim(),
        saleItems: saleItems,
      );
      setState(() {
        if (_shiftNumber == 1) {
          _canSubmitShift1 = false;
        } else {
          _canSubmitShift2 = false;
        }
        _saleQuantities.clear();
      });
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(s.get('cashflowSuccess')), backgroundColor: Colors.green.shade700),
        );
      }
    } catch (e) {
      final msg = e.toString().contains('ALREADY_CLOSED') ? s.get('alreadyClosed') : e.toString();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg), backgroundColor: Colors.red));
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings(widget.lang);
    if (_loading) return const Center(child: CircularProgressIndicator());

    return RefreshIndicator(
      onRefresh: _loadData,
      child: SingleChildScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Shift 1 / Shift 2 Selector
            SegmentedButton<int>(
              segments: [
                ButtonSegment(
                  value: 1,
                  label: Text('${s.get('shift1')} ${_canSubmitShift1 ? '' : '🔒'}'),
                  icon: const Icon(Icons.wb_sunny_outlined),
                ),
                ButtonSegment(
                  value: 2,
                  label: Text('${s.get('shift2')} ${_canSubmitShift2 ? '' : '🔒'}'),
                  icon: const Icon(Icons.nights_stay_outlined),
                ),
              ],
              selected: {_shiftNumber},
              onSelectionChanged: (val) {
                setState(() => _shiftNumber = val.first);
                _applyPosSummary(_shiftNumber);
              },
            ),
            const SizedBox(height: 8),
            OutlinedButton.icon(
              onPressed: _loadData,
              icon: const Icon(Icons.sync, size: 18),
              label: Text(s.get('syncFromPos')),
            ),
            const SizedBox(height: 10),

            if (!_canSubmitCurrent)
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(14),
                margin: const EdgeInsets.only(bottom: 16),
                decoration: BoxDecoration(
                  color: Colors.amber.shade50,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: Colors.amber.shade300),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.lock_outline, color: Colors.amber),
                    const SizedBox(width: 10),
                    Expanded(child: Text(s.get('alreadyClosed'), style: const TextStyle(fontWeight: FontWeight.w600))),
                  ],
                ),
              ),

            // Per-Branch Menu Sales Section
            Card(
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
              child: ExpansionTile(
                initiallyExpanded: false,
                leading: Icon(Icons.restaurant_menu, color: Colors.orange.shade700),
                title: Text(s.get('menuSales'), style: const TextStyle(fontWeight: FontWeight.bold)),
                subtitle: Text(
                  '${s.get('menuSalesTotal')}: ${_menuSalesTotal.toStringAsFixed(2)}',
                  style: TextStyle(color: Colors.orange.shade800, fontWeight: FontWeight.w600),
                ),
                children: _menuItems.isEmpty
                    ? [
                        Padding(
                          padding: const EdgeInsets.all(16),
                          child: Text(s.get('noMenuItems'), style: TextStyle(color: Colors.grey.shade600)),
                        )
                      ]
                    : _menuItems.map((m) {
                        final item = m as Map<String, dynamic>;
                        final id = item['id'] as String;
                        final price = (item['price'] as num).toDouble();
                        final qty = _saleQuantities[id] ?? 0;
                        return ListTile(
                          title: Text(_localizedMenuName(item), style: const TextStyle(fontWeight: FontWeight.w600)),
                          subtitle: Text('${price.toStringAsFixed(2)}'),
                          trailing: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              IconButton(
                                onPressed: () => setState(() => _saleQuantities[id] = (qty - 1).clamp(0, 9999)),
                                icon: const Icon(Icons.remove_circle_outline, color: Colors.red),
                              ),
                              Text('$qty', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
                              IconButton(
                                onPressed: () => setState(() => _saleQuantities[id] = qty + 1),
                                icon: const Icon(Icons.add_circle_outline, color: Colors.green),
                              ),
                            ],
                          ),
                        );
                      }).toList(),
              ),
            ),
            const SizedBox(height: 14),

            // Expenses & Refund (Расход & Возврат)
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _expensesCtrl,
                    keyboardType: const TextInputType.numberWithOptions(decimal: true),
                    onChanged: (_) => setState(() {}),
                    decoration: InputDecoration(
                      labelText: s.get('expenses'),
                      prefixIcon: const Icon(Icons.receipt_long, color: Colors.red),
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: TextField(
                    controller: _refundCtrl,
                    keyboardType: const TextInputType.numberWithOptions(decimal: true),
                    onChanged: (_) => setState(() {}),
                    decoration: InputDecoration(
                      labelText: s.get('refund'),
                      prefixIcon: const Icon(Icons.assignment_return_outlined, color: Colors.deepOrange),
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),

            TextField(
              controller: _reasonCtrl,
              decoration: InputDecoration(
                labelText: s.get('expenseReason'),
                prefixIcon: const Icon(Icons.note_alt_outlined),
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
              ),
            ),
            const SizedBox(height: 12),

            // Card & Cash Sales (Карта & Наличный)
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _cardCtrl,
                    keyboardType: const TextInputType.numberWithOptions(decimal: true),
                    onChanged: (_) => setState(() {}),
                    decoration: InputDecoration(
                      labelText: s.get('cardSales'),
                      prefixIcon: const Icon(Icons.credit_card, color: Colors.blue),
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: TextField(
                    controller: _cashSalesCtrl,
                    keyboardType: const TextInputType.numberWithOptions(decimal: true),
                    onChanged: (_) => setState(() {}),
                    decoration: InputDecoration(
                      labelText: s.get('cashSales'),
                      prefixIcon: const Icon(Icons.payments_outlined, color: Colors.green),
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),

            // Yandex (with 35% deduction)
            TextField(
              controller: _yandexCtrl,
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              onChanged: (_) => setState(() {}),
              decoration: InputDecoration(
                labelText: s.get('yandexGross'),
                prefixIcon: const Icon(Icons.local_taxi_outlined, color: Colors.amber),
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
              ),
            ),
            const SizedBox(height: 6),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: Colors.amber.shade50,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: Colors.amber.shade200),
              ),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(s.get('yandexNet65'), style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13)),
                  Text(
                    _yandexNet.toStringAsFixed(2),
                    style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: Colors.amber.shade900),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),

            // Morning Cash & Cash in Register Now (Был в кассе утром & В кассе)
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _cashBeforeCtrl,
                    keyboardType: const TextInputType.numberWithOptions(decimal: true),
                    onChanged: (_) => setState(() {}),
                    decoration: InputDecoration(
                      labelText: s.get('cashBeforeShift'),
                      prefixIcon: const Icon(Icons.wb_twilight, color: Colors.teal),
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: TextField(
                    controller: _cashAfterCtrl,
                    keyboardType: const TextInputType.numberWithOptions(decimal: true),
                    onChanged: (_) => setState(() {}),
                    decoration: InputDecoration(
                      labelText: s.get('cashAfterShift'),
                      prefixIcon: const Icon(Icons.point_of_sale, color: Colors.green),
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 6),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: Colors.green.shade50,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: Colors.green.shade200),
              ),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(s.get('expectedInRegister'), style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13)),
                  Text(
                    '${_expectedInRegister.toStringAsFixed(2)}  (Δ ${_cashDelta.toStringAsFixed(2)})',
                    style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14, color: Colors.green.shade800),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),

            // Shift Summary Card
            Card(
              color: Colors.orange.shade50,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(s.get('grossAll'), style: const TextStyle(fontSize: 15)),
                        Text(_grossAll.toStringAsFixed(2), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(s.get('totalRevenue'), style: const TextStyle(fontSize: 16)),
                        Text(_total.toStringAsFixed(2), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
                      ],
                    ),
                    const Divider(),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(s.get('netAmount'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
                        Text(
                          _net.toStringAsFixed(2),
                          style: TextStyle(fontSize: 22, fontWeight: FontWeight.bold, color: Colors.orange.shade800),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 20),

            SizedBox(
              width: double.infinity,
              height: 50,
              child: FilledButton.icon(
                onPressed: (!_canSubmitCurrent || _submitting) ? null : _submit,
                style: FilledButton.styleFrom(backgroundColor: Colors.orange.shade700),
                icon: const Icon(Icons.check_circle_outline),
                label: _submitting
                    ? const CircularProgressIndicator(color: Colors.white)
                    : Text(s.get('submitCashflow'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
