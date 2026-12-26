import 'package:flutter/material.dart';
import '../api_service.dart';
import '../l10n.dart';

class SupplyOrdersScreen extends StatefulWidget {
  final ApiService api;
  final String lang;

  const SupplyOrdersScreen({super.key, required this.api, required this.lang});

  @override
  State<SupplyOrdersScreen> createState() => _SupplyOrdersScreenState();
}

class _SupplyOrdersScreenState extends State<SupplyOrdersScreen> {
  List<dynamic> _categories = [];
  int _selectedCatIdx = 0;
  final Map<String, double> _quantities = {};
  final Map<String, String> _itemNotes = {};
  final _generalNoteCtrl = TextEditingController();
  bool _loading = true;
  bool _submitting = false;

  @override
  void initState() {
    super.initState();
    _loadCatalog();
  }

  Future<void> _loadCatalog() async {
    setState(() => _loading = true);
    try {
      final cats = await widget.api.fetchCatalog();
      setState(() {
        _categories = cats;
        for (final cat in cats) {
          for (final p in (cat['products'] as List<dynamic>)) {
            _quantities.putIfAbsent(p['id'], () => (p['defaultQty'] as num).toDouble());
          }
        }
      });
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  String _localized(Map<String, dynamic> obj, String prefix) {
    if (widget.lang == 'ar') return obj['${prefix}Ar'] ?? '';
    if (widget.lang == 'ru') return obj['${prefix}Ru'] ?? '';
    return obj['${prefix}En'] ?? '';
  }

  void _fillDefaults() {
    setState(() {
      for (final cat in _categories) {
        for (final p in (cat['products'] as List<dynamic>)) {
          _quantities[p['id']] = (p['defaultQty'] as num).toDouble();
        }
      }
    });
  }

  void _clearAll() {
    setState(() {
      for (final key in _quantities.keys) {
        _quantities[key] = 0;
      }
    });
  }

  Future<void> _sendOrder() async {
    final s = AppStrings(widget.lang);
    final items = _quantities.entries
        .where((e) => e.value > 0)
        .map((e) => {
              'productId': e.key,
              'quantity': e.value,
              if ((_itemNotes[e.key] ?? '').isNotEmpty) 'note': _itemNotes[e.key],
            })
        .toList();

    if (items.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(s.get('selectItems'))));
      return;
    }

    setState(() => _submitting = true);
    try {
      await widget.api.submitOrder(items: items, note: _generalNoteCtrl.text.trim());
      _generalNoteCtrl.clear();
      _itemNotes.clear();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(s.get('orderSent')), backgroundColor: Colors.green.shade700),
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

  void _showHistory() async {
    final s = AppStrings(widget.lang);
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (ctx) => DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.75,
        builder: (_, ctrl) => FutureBuilder<List<dynamic>>(
          future: widget.api.fetchOrders(),
          builder: (_, snap) {
            if (!snap.hasData) {
              return const Center(child: CircularProgressIndicator());
            }
            final orders = snap.data!;
            if (orders.isEmpty) {
              return Center(child: Text(s.get('noOrders')));
            }
            return ListView.builder(
              controller: ctrl,
              padding: const EdgeInsets.all(16),
              itemCount: orders.length,
              itemBuilder: (_, idx) {
                final o = orders[idx];
                final status = o['status'] as String;
                final statusLabel = status == 'NEW'
                    ? s.get('statusNew')
                    : status == 'PREPARING'
                        ? s.get('statusPreparing')
                        : s.get('statusDelivered');
                final color = status == 'NEW'
                    ? Colors.amber
                    : status == 'PREPARING'
                        ? Colors.blue
                        : Colors.green;
                return Card(
                  margin: const EdgeInsets.only(bottom: 10),
                  child: ListTile(
                    title: Text('${o['createdAt'].toString().substring(0, 16).replaceAll('T', ' ')}'),
                    subtitle: Text('${(o['items'] as List).length} items'),
                    trailing: Chip(
                      label: Text(statusLabel, style: const TextStyle(color: Colors.white, fontSize: 12)),
                      backgroundColor: color,
                    ),
                  ),
                );
              },
            );
          },
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings(widget.lang);
    if (_loading) return const Center(child: CircularProgressIndicator());
    if (_categories.isEmpty) return Center(child: Text(s.get('noOrders')));

    final currentCat = _categories[_selectedCatIdx];
    final products = currentCat['products'] as List<dynamic>;

    return Column(
      children: [
        // Category Selector + Quick Actions
        Container(
          color: Colors.white,
          padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 12),
          child: Column(
            children: [
              SizedBox(
                height: 46,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  itemCount: _categories.length,
                  separatorBuilder: (_, __) => const SizedBox(width: 8),
                  itemBuilder: (_, idx) {
                    final cat = _categories[idx];
                    final selected = idx == _selectedCatIdx;
                    return ChoiceChip(
                      selected: selected,
                      selectedColor: Colors.orange.shade600,
                      label: Text(
                        '${cat['icon']} ${_localized(cat, 'name')}',
                        style: TextStyle(color: selected ? Colors.white : Colors.black87, fontWeight: FontWeight.w600),
                      ),
                      onSelected: (_) => setState(() => _selectedCatIdx = idx),
                    );
                  },
                ),
              ),
              const SizedBox(height: 6),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  TextButton.icon(
                    onPressed: _showHistory,
                    icon: const Icon(Icons.history, size: 18),
                    label: Text(s.get('orderHistory')),
                  ),
                  Row(
                    children: [
                      TextButton(onPressed: _clearAll, child: Text(s.get('clearAll'))),
                      TextButton(onPressed: _fillDefaults, child: Text(s.get('useDefaults'))),
                    ],
                  ),
                ],
              ),
            ],
          ),
        ),

        // Product Cards List
        Expanded(
          child: ListView.builder(
            padding: const EdgeInsets.all(12),
            itemCount: products.length,
            itemBuilder: (_, idx) {
              final p = products[idx] as Map<String, dynamic>;
              final id = p['id'] as String;
              final qty = _quantities[id] ?? 0;
              final unit = _localized(p, 'unit');

              return Card(
                margin: const EdgeInsets.only(bottom: 10),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14),
                  side: BorderSide(color: qty > 0 ? Colors.orange.shade300 : Colors.grey.shade200),
                ),
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Column(
                    children: [
                      Row(
                        children: [
                          Container(
                            width: 48,
                            height: 48,
                            alignment: Alignment.center,
                            decoration: BoxDecoration(
                              color: Colors.orange.shade50,
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: Text(p['icon'] ?? '📦', style: const TextStyle(fontSize: 26)),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(_localized(p, 'name'), style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
                                Text('${p['defaultQty']} $unit', style: TextStyle(color: Colors.grey.shade600, fontSize: 12)),
                              ],
                            ),
                          ),
                          Row(
                            children: [
                              IconButton(
                                onPressed: () => setState(() => _quantities[id] = (qty - 1).clamp(0, 9999)),
                                icon: const Icon(Icons.remove_circle_outline, color: Colors.red),
                              ),
                              SizedBox(
                                width: 52,
                                child: Text(
                                  '${qty % 1 == 0 ? qty.toInt() : qty} $unit',
                                  textAlign: TextAlign.center,
                                  style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14),
                                ),
                              ),
                              IconButton(
                                onPressed: () => setState(() => _quantities[id] = qty + 1),
                                icon: const Icon(Icons.add_circle_outline, color: Colors.green),
                              ),
                            ],
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      TextField(
                        onChanged: (v) => _itemNotes[id] = v,
                        decoration: InputDecoration(
                          hintText: s.get('itemNote'),
                          isDense: true,
                          contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                          border: OutlineInputBorder(borderRadius: BorderRadius.circular(8)),
                        ),
                      ),
                    ],
                  ),
                ),
              );
            },
          ),
        ),

        // Bottom Submit Bar
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: Colors.white,
            boxShadow: [BoxShadow(color: Colors.black.withOpacity(0.06), blurRadius: 8, offset: const Offset(0, -2))],
          ),
          child: Column(
            children: [
              TextField(
                controller: _generalNoteCtrl,
                decoration: InputDecoration(
                  hintText: s.get('generalNote'),
                  isDense: true,
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                ),
              ),
              const SizedBox(height: 8),
              SizedBox(
                width: double.infinity,
                height: 48,
                child: FilledButton.icon(
                  onPressed: _submitting ? null : _sendOrder,
                  style: FilledButton.styleFrom(backgroundColor: Colors.orange.shade700),
                  icon: const Icon(Icons.send),
                  label: _submitting
                      ? const CircularProgressIndicator(color: Colors.white)
                      : Text(s.get('sendOrder'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
