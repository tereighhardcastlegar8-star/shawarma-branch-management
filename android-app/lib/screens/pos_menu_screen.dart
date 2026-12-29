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
  String _selectedCategory = 'LAVASH'; // LAVASH | PITA | PLATE | OTHER
  String _paymentMethod = 'CASH'; // CASH | CARD | MIXED
  final _splitCashCtrl = TextEditingController(text: '0');
  final _splitCardCtrl = TextEditingController(text: '0');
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

  String _resolveCategory(Map<String, dynamic> item) {
    final raw = item['category']?.toString().toUpperCase();
    if (raw == 'LAVASH' ||
        raw == 'PITA' ||
        raw == 'PLATE' ||
        raw == 'DRINKS' ||
        raw == 'ADDONS' ||
        raw == 'OTHER') {
      return raw!;
    }
    final name = (item['nameRu'] ?? '').toString().toLowerCase();
    if (name.contains('пит')) return 'PITA';
    if (name.contains('тарел')) return 'PLATE';
    if (name.contains('кола') ||
        name.contains('фанта') ||
        name.contains('чай') ||
        name.contains('кофе') ||
        name.contains('вода') ||
        name.contains('сок') ||
        name.contains('напит')) {
      return 'DRINKS';
    }
    if (name.contains('добав')) return 'ADDONS';
    return 'LAVASH';
  }

  int _categoryCartCount(String category) {
    int count = 0;
    for (final m in _menuItems) {
      final item = m as Map<String, dynamic>;
      if (_resolveCategory(item) == category) {
        count += _cart[item['id']] ?? 0;
      }
    }
    return count;
  }

  String _categoryEmoji(String category) {
    switch (category) {
      case 'PITA':
        return '🥙';
      case 'PLATE':
        return '🍽️';
      case 'DRINKS':
        return '🥤';
      case 'ADDONS':
        return '🧀';
      case 'OTHER':
        return '📦';
      default:
        return '🌯';
    }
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

  void _initSplitDefaults() {
    final half = (_cartTotal / 2);
    _splitCashCtrl.text = half.toStringAsFixed(2);
    _splitCardCtrl.text = (_cartTotal - half).toStringAsFixed(2);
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

    double? cashPaid;
    double? cardPaid;
    if (_paymentMethod == 'MIXED') {
      cashPaid = double.tryParse(_splitCashCtrl.text) ?? 0;
      cardPaid = double.tryParse(_splitCardCtrl.text) ?? 0;
      if ((cashPaid + cardPaid - _cartTotal).abs() > 0.05) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(s.get('splitMismatch')), backgroundColor: Colors.red),
        );
        return;
      }
    }

    setState(() => _submitting = true);
    try {
      await widget.api.submitPosOrder(
        shiftNumber: _shiftNumber,
        paymentMethod: _paymentMethod,
        cashPaid: cashPaid,
        cardPaid: cardPaid,
        items: items,
      );
      setState(() {
        _cart.clear();
        _splitCashCtrl.text = '0';
        _splitCardCtrl.text = '0';
      });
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
                        final cPaid = (o['cashPaid'] as num?)?.toDouble() ?? 0;
                        final cardP = (o['cardPaid'] as num?)?.toDouble() ?? 0;
                        final pmLabel = pm == 'MIXED'
                            ? '${s.get('paymentCash')}: ${cPaid.toStringAsFixed(0)} + ${s.get('paymentCard')}: ${cardP.toStringAsFixed(0)}'
                            : pm == 'CARD'
                                ? s.get('paymentCard')
                                : s.get('paymentCash');
                        final items = (o['items'] as List<dynamic>)
                            .map((i) => '${_localizedName(i['menuItem'])} ×${i['quantity']}')
                            .join(', ');
                        return Card(
                          child: ListTile(
                            leading: Icon(
                              pm == 'CARD' ? Icons.credit_card : Icons.payments_outlined,
                              color: pm == 'CARD' ? Colors.blue : Colors.green,
                            ),
                            title: Text('${total.toStringAsFixed(2)} • $pmLabel', style: const TextStyle(fontWeight: FontWeight.bold)),
                            subtitle: Text(items),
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

    final filteredItems = _menuItems
        .where((m) => _resolveCategory(m as Map<String, dynamic>) == _selectedCategory)
        .toList();
    final hasOther = _menuItems.any((m) => _resolveCategory(m as Map<String, dynamic>) == 'OTHER');

    final categories = <Map<String, String>>[
      {'id': 'LAVASH', 'label': 'Лаваш', 'emoji': '🌯'},
      {'id': 'PITA', 'label': 'Пита', 'emoji': '🥙'},
      {'id': 'PLATE', 'label': 'Тарелка', 'emoji': '🍽️'},
      {'id': 'DRINKS', 'label': 'Напитки', 'emoji': '🥤'},
      {'id': 'ADDONS', 'label': 'Добавки', 'emoji': '🧀'},
      if (hasOther) {'id': 'OTHER', 'label': 'Другое', 'emoji': '📦'},
    ];

    return Column(
      children: [
        // Top Shift + Saved Orders Summary Bar
        Container(
          color: Colors.white,
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          child: Row(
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
        ),

        // Fast Category Group Selector: Лаваш | Пита | Тарелка | Напитки | Добавки
        Container(
          width: double.infinity,
          color: Colors.orange.shade50,
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
          child: SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: categories.map((cat) {
                final id = cat['id']!;
                final isSelected = _selectedCategory == id;
                final count = _categoryCartCount(id);
                return Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 4),
                  child: InkWell(
                    onTap: () => setState(() => _selectedCategory = id),
                    borderRadius: BorderRadius.circular(12),
                    child: AnimatedContainer(
                      duration: const Duration(milliseconds: 150),
                      padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 14),
                      decoration: BoxDecoration(
                        color: isSelected ? Colors.orange.shade700 : Colors.white,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(
                          color: isSelected ? Colors.orange.shade800 : Colors.orange.shade200,
                          width: 1.5,
                        ),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(cat['emoji']!, style: const TextStyle(fontSize: 16)),
                          const SizedBox(width: 6),
                          Text(
                            count > 0 ? '${cat['label']!} ($count)' : cat['label']!,
                            style: TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w700,
                              color: isSelected ? Colors.white : Colors.orange.shade900,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                );
              }).toList(),
            ),
          ),
        ),

        // Menu List
        Expanded(
          child: filteredItems.isEmpty
              ? RefreshIndicator(
                  onRefresh: _loadAll,
                  child: ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    children: [
                      const SizedBox(height: 100),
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
                    itemCount: filteredItems.length,
                    itemBuilder: (_, idx) {
                      final item = filteredItems[idx] as Map<String, dynamic>;
                      final id = item['id'] as String;
                      final price = (item['price'] as num).toDouble();
                      final qty = _cart[id] ?? 0;
                      final emoji = _categoryEmoji(_resolveCategory(item));

                      return Card(
                        margin: const EdgeInsets.only(bottom: 10),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14),
                          side: BorderSide(color: qty > 0 ? Colors.orange.shade400 : Colors.grey.shade200),
                        ),
                        child: InkWell(
                          borderRadius: BorderRadius.circular(14),
                          onTap: () => setState(() {
                            _cart[id] = qty + 1;
                            if (_paymentMethod == 'MIXED') _initSplitDefaults();
                          }),
                          child: ListTile(
                            leading: CircleAvatar(
                              backgroundColor: Colors.orange.shade50,
                              child: Text(emoji, style: const TextStyle(fontSize: 22)),
                            ),
                            title: Text(_localizedName(item), style: const TextStyle(fontWeight: FontWeight.bold)),
                            subtitle: Text('${price.toStringAsFixed(2)}', style: TextStyle(color: Colors.orange.shade800, fontWeight: FontWeight.w600)),
                            trailing: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                IconButton(
                                  onPressed: () => setState(() {
                                    _cart[id] = (qty - 1).clamp(0, 9999);
                                    if (_paymentMethod == 'MIXED') _initSplitDefaults();
                                  }),
                                  icon: const Icon(Icons.remove_circle_outline, color: Colors.red),
                                ),
                                Text('$qty', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
                                IconButton(
                                  onPressed: () => setState(() {
                                    _cart[id] = qty + 1;
                                    if (_paymentMethod == 'MIXED') _initSplitDefaults();
                                  }),
                                  icon: const Icon(Icons.add_circle_outline, color: Colors.green),
                                ),
                              ],
                            ),
                          ),
                        ),
                      );
                    },
                  ),
                ),
        ),

        // Bottom Checkout Bar: Cash, Card, or Split (Cash + Card)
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
                  ButtonSegment(
                    value: 'CASH',
                    label: Text(s.get('paymentCash'), style: const TextStyle(fontSize: 12), softWrap: false),
                    icon: const Icon(Icons.payments_outlined, size: 18),
                  ),
                  ButtonSegment(
                    value: 'CARD',
                    label: Text(s.get('paymentCard'), style: const TextStyle(fontSize: 12), softWrap: false),
                    icon: const Icon(Icons.credit_card, size: 18),
                  ),
                  ButtonSegment(
                    value: 'MIXED',
                    label: Text(s.get('paymentMixed'), style: const TextStyle(fontSize: 12), softWrap: false),
                    icon: const Icon(Icons.call_split, size: 18),
                  ),
                ],
                selected: {_paymentMethod},
                onSelectionChanged: (v) {
                  setState(() {
                    _paymentMethod = v.first;
                    if (_paymentMethod == 'MIXED') {
                      _initSplitDefaults();
                    }
                  });
                },
              ),
              if (_paymentMethod == 'MIXED') ...[
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _splitCashCtrl,
                        keyboardType: const TextInputType.numberWithOptions(decimal: true),
                        onChanged: (val) {
                          final c = double.tryParse(val) ?? 0;
                          final rem = (_cartTotal - c).clamp(0, _cartTotal);
                          _splitCardCtrl.text = rem.toStringAsFixed(2);
                        },
                        decoration: InputDecoration(
                          labelText: s.get('cashAmountInput'),
                          isDense: true,
                          border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: TextField(
                        controller: _splitCardCtrl,
                        keyboardType: const TextInputType.numberWithOptions(decimal: true),
                        decoration: InputDecoration(
                          labelText: s.get('cardAmountInput'),
                          isDense: true,
                          border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                        ),
                      ),
                    ),
                  ],
                ),
              ],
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
