import 'package:flutter/material.dart';
import '../api_service.dart';
import '../l10n.dart';

class PosMenuScreen extends StatefulWidget {
  final ApiService api;
  final String lang;

  const PosMenuScreen({super.key, required this.api, required this.lang});

  @override
  State<PosMenuScreen> createState() => _PosMenuScreenState();
}

class _PosMenuScreenState extends State<PosMenuScreen> {
  List<dynamic> _menuItems = [];
  List<dynamic> _savedOrders = [];
  Map<String, dynamic> _summary = {};
  final Map<String, int> _cart = {};
  int _shiftNumber = 1;
  String _paymentMethod = 'CASH'; // CASH | CARD | YANDEX
  bool _loading = true;
  bool _submitting = false;

  @override
  void initState() {
    super.initState();
    _loadAll();
  }

  Future<void> _loadAll() async {
    setState(() => _loading = true);
    try {
      final results = await Future.wait([
        widget.api.fetchMenu(),
        widget.api.fetchPosOrders(_shiftNumber),
      ]);
      setState(() {
        _menuItems = results[0] as List<dynamic>;
        final posData = results[1] as Map<String, dynamic>;
        _savedOrders = (posData['orders'] as List<dynamic>?) ?? [];
        _summary = (posData['summary'] as Map<String, dynamic>?) ?? {};
      });
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  String _localizedName(Map<String, dynamic> item) {
    if (widget.lang == 'ar') return item['nameAr'] ?? '';
    if (widget.lang == 'ru') return item['nameRu'] ?? '';
    return item['nameEn'] ?? '';
  }

  double get _cartTotal {
    double sum = 0;
    for (final m in _menuItems) {
      final item = m as Map<String, dynamic>;
      final qty = _cart[item['id']] ?? 0;
      if (qty > 0) {
        sum += ((item['price'] as num).toDouble()) * qty;
      }
    }
    return sum;
  }

  Future<void> _saveOrder() async {
    final s = AppStrings(widget.lang);
    final items = _cart.entries
        .where((e) => e.value > 0)
        .map((e) => {'menuItemId': e.key, 'quantity': e.value})
        .toList();

    if (items.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(s.get('selectItems'))));
      return;
    }

    setState(() => _submitting = true);
    try {
      await widget.api.submitPosOrder(
        shiftNumber: _shiftNumber,
        paymentMethod: _paymentMethod,
        items: items,
      );
      setState(() => _cart.clear());
      await _loadAll();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(s.get('customerOrderSaved')), backgroundColor: Colors.green.shade700),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString()), backgroundColor: Colors.red));
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  void _showSavedOrdersSheet() {
    final s = AppStrings(widget.lang);
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (_) => DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.7,
        builder: (_, ctrl) => Column(
          children: [
            Padding(
              padding: const EdgeInsets.all(16),
              child: Text(
                '${s.get('savedOrdersToday')} (${_savedOrders.length})',
                style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
              ),
            ),
            Expanded(
              child: _savedOrders.isEmpty
                  ? Center(child: Text(s.get('noOrders')))
                  : ListView.builder(
                      controller: ctrl,
                      padding: const EdgeInsets.symmetric(horizontal: 12),
                      itemCount: _savedOrders.length,
                      itemBuilder: (_, idx) {
                        final o = _savedOrders[idx] as Map<String, dynamic>;
                        final pm = o['paymentMethod'] as String;
                        final total = (o['totalAmount'] as num).toDouble();
                        final items = (o['items'] as List<dynamic>)
                            .map((i) => '${_localizedName(i['menuItem'])} ×${i['quantity']}')
                            .join(', ');
                        return Card(
                          child: ListTile(
                            title: Text('${total.toStringAsFixed(2)} • $pm', style: const TextStyle(fontWeight: FontWeight.bold)),
                            subtitle: Text(items),
                            trailing: IconButton(
                              icon: const Icon(Icons.delete_outline, color: Colors.red),
                              onPressed: () async {
                                await widget.api.deletePosOrder(o['id'] as String);
                                if (mounted) Navigator.pop(context);
                                _loadAll();
                              },
                            ),
                          ),
                        );
                      },
                    ),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings(widget.lang);
    if (_loading) return const Center(child: CircularProgressIndicator());

    return Column(
      children: [
        // Top Shift + Saved Orders Summary Bar
        Container(
          color: Colors.white,
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          child: Column(
            children: [
              Row(
                children: [
                  Expanded(
                    child: SegmentedButton<int>(
                      segments: [
                        ButtonSegment(value: 1, label: Text(s.get('shift1'))),
                        ButtonSegment(value: 2, label: Text(s.get('shift2'))),
                      ],
                      selected: {_shiftNumber},
                      onSelectionChanged: (v) {
                        setState(() => _shiftNumber = v.first);
                        _loadAll();
                      },
                    ),
                  ),
                  const SizedBox(width: 8),
                  ActionChip(
                    avatar: const Icon(Icons.receipt_long, size: 18),
                    label: Text('${_savedOrders.length} (${(_summary['menuSalesTotal'] ?? 0).toString()})'),
                    onPressed: _showSavedOrdersSheet,
                  ),
                ],
              ),
            ],
          ),
        ),

        // Menu Grid / List
        Expanded(
          child: _menuItems.isEmpty
              ? RefreshIndicator(
                  onRefresh: _loadAll,
                  child: ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    children: [
                      const SizedBox(height: 120),
                      Center(
                        child: Column(
                          children: [
                            Text(s.get('noMenuItems'), style: TextStyle(color: Colors.grey.shade700, fontSize: 15)),
                            const SizedBox(height: 12),
                            OutlinedButton.icon(
                              onPressed: _loadAll,
                              icon: const Icon(Icons.refresh),
                              label: Text(s.get('refresh')),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                )
              : RefreshIndicator(
                  onRefresh: _loadAll,
                  child: ListView.builder(
                    padding: const EdgeInsets.all(12),
                    itemCount: _menuItems.length,
                    itemBuilder: (_, idx) {
                      final item = _menuItems[idx] as Map<String, dynamic>;
                      final id = item['id'] as String;
                      final price = (item['price'] as num).toDouble();
                      final qty = _cart[id] ?? 0;

                      return Card(
                        margin: const EdgeInsets.only(bottom: 10),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14),
                          side: BorderSide(color: qty > 0 ? Colors.orange.shade400 : Colors.grey.shade200),
                        ),
                        child: ListTile(
                          leading: CircleAvatar(
                            backgroundColor: Colors.orange.shade50,
                            child: const Text('🥙', style: TextStyle(fontSize: 22)),
                          ),
                          title: Text(_localizedName(item), style: const TextStyle(fontWeight: FontWeight.bold)),
                          subtitle: Text('${price.toStringAsFixed(2)}', style: TextStyle(color: Colors.orange.shade800, fontWeight: FontWeight.w600)),
                          trailing: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              IconButton(
                                onPressed: () => setState(() => _cart[id] = (qty - 1).clamp(0, 9999)),
                                icon: const Icon(Icons.remove_circle_outline, color: Colors.red),
                              ),
                              Text('$qty', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
                              IconButton(
                                onPressed: () => setState(() => _cart[id] = qty + 1),
                                icon: const Icon(Icons.add_circle_outline, color: Colors.green),
                              ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                ),
        ),

        // Bottom Checkout & Save to Cashflow Bar
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: Colors.white,
            boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.06), blurRadius: 8, offset: const Offset(0, -2))],
          ),
          child: Column(
            children: [
              SegmentedButton<String>(
                segments: [
                  ButtonSegment(value: 'CASH', label: Text(s.get('paymentCash')), icon: const Icon(Icons.payments_outlined)),
                  ButtonSegment(value: 'CARD', label: Text(s.get('paymentCard')), icon: const Icon(Icons.credit_card)),
                  ButtonSegment(value: 'YANDEX', label: Text(s.get('paymentYandex')), icon: const Icon(Icons.local_taxi_outlined)),
                ],
                selected: {_paymentMethod},
                onSelectionChanged: (v) => setState(() => _paymentMethod = v.first),
              ),
              if (_paymentMethod == 'YANDEX' && _cartTotal > 0)
                Padding(
                  padding: const EdgeInsets.only(top: 6),
                  child: Text(
                    '${s.get('yandexNet65')}: ${(_cartTotal * 0.65).toStringAsFixed(2)}',
                    style: TextStyle(color: Colors.amber.shade900, fontWeight: FontWeight.w600, fontSize: 12),
                  ),
                ),
              const SizedBox(height: 8),
              SizedBox(
                width: double.infinity,
                height: 48,
                child: FilledButton.icon(
                  onPressed: _submitting ? null : _saveOrder,
                  style: FilledButton.styleFrom(backgroundColor: Colors.orange.shade700),
                  icon: const Icon(Icons.point_of_sale),
                  label: _submitting
                      ? const CircularProgressIndicator(color: Colors.white)
                      : Text(
                          '${s.get('saveCustomerOrder')} (${_cartTotal.toStringAsFixed(2)})',
                          style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold),
                        ),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
