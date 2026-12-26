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
  final _cardCtrl = TextEditingController(text: '0');
  final _cashCtrl = TextEditingController(text: '0');
  final _expensesCtrl = TextEditingController(text: '0');
  final _reasonCtrl = TextEditingController();

  bool _loading = true;
  bool _submitting = false;
  bool _canSubmit = true;

  @override
  void initState() {
    super.initState();
    _checkToday();
  }

  Future<void> _checkToday() async {
    setState(() => _loading = true);
    try {
      final res = await widget.api.fetchTodayCashflow();
      setState(() => _canSubmit = res['canSubmit'] == true);
    } catch (_) {} finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  double get _card => double.tryParse(_cardCtrl.text) ?? 0;
  double get _cash => double.tryParse(_cashCtrl.text) ?? 0;
  double get _expenses => double.tryParse(_expensesCtrl.text) ?? 0;
  double get _total => _card + _cash;
  double get _net => _total - _expenses;

  Future<void> _submit() async {
    final s = AppStrings(widget.lang);
    if (_expenses > 0 && _reasonCtrl.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(s.get('expenseReasonReq'))));
      return;
    }

    setState(() => _submitting = true);
    try {
      await widget.api.submitCashflow(
        cardAmount: _card,
        cashAmount: _cash,
        expensesAmount: _expenses,
        expenseReason: _reasonCtrl.text.trim(),
      );
      setState(() => _canSubmit = false);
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

    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        children: [
          if (!_canSubmit)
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

          TextField(
            controller: _cardCtrl,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            onChanged: (_) => setState(() {}),
            decoration: InputDecoration(
              labelText: s.get('cardSales'),
              prefixIcon: const Icon(Icons.credit_card, color: Colors.blue),
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
            ),
          ),
          const SizedBox(height: 14),

          TextField(
            controller: _cashCtrl,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            onChanged: (_) => setState(() {}),
            decoration: InputDecoration(
              labelText: s.get('cashSales'),
              prefixIcon: const Icon(Icons.payments_outlined, color: Colors.green),
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
            ),
          ),
          const SizedBox(height: 14),

          TextField(
            controller: _expensesCtrl,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            onChanged: (_) => setState(() {}),
            decoration: InputDecoration(
              labelText: s.get('expenses'),
              prefixIcon: const Icon(Icons.receipt_long, color: Colors.red),
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
            ),
          ),
          const SizedBox(height: 14),

          TextField(
            controller: _reasonCtrl,
            decoration: InputDecoration(
              labelText: s.get('expenseReason'),
              prefixIcon: const Icon(Icons.note_alt_outlined),
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
            ),
          ),
          const SizedBox(height: 20),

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
              onPressed: (!_canSubmit || _submitting) ? null : _submit,
              style: FilledButton.styleFrom(backgroundColor: Colors.orange.shade700),
              icon: const Icon(Icons.check_circle_outline),
              label: _submitting
                  ? const CircularProgressIndicator(color: Colors.white)
                  : Text(s.get('submitCashflow'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
            ),
          ),
        ],
      ),
    );
  }
}
