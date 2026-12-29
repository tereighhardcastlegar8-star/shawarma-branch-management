import 'package:flutter/material.dart';
import 'api_service.dart';
import 'l10n.dart';
import 'screens/login_screen.dart';
import 'screens/supply_orders_screen.dart';
import 'screens/pos_menu_screen.dart';
import 'screens/cashflow_screen.dart';
import 'screens/tasks_screen.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final api = ApiService();
  await api.init();
  runApp(ShawarmaBranchApp(api: api));
}

class ShawarmaBranchApp extends StatefulWidget {
  final ApiService api;

  const ShawarmaBranchApp({super.key, required this.api});

  @override
  State<ShawarmaBranchApp> createState() => _ShawarmaBranchAppState();
}

class _ShawarmaBranchAppState extends State<ShawarmaBranchApp> {
  static const String _lang = 'ru';
  late bool _loggedIn;
  int _tabIndex = 0;
  int _pendingTasksCount = 0;

  @override
  void initState() {
    super.initState();
    _loggedIn = widget.api.token != null;
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings(_lang);

    return MaterialApp(
      debugShowCheckedModeBanner: false,
      title: s.get('appTitle'),
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: Colors.orange),
        useMaterial3: true,
      ),
      builder: (context, child) {
        return Directionality(
          textDirection: TextDirection.ltr,
          child: child!,
        );
      },
      home: !_loggedIn
          ? LoginScreen(
              api: widget.api,
              lang: _lang,
              onLoginSuccess: () => setState(() => _loggedIn = true),
            )
          : Scaffold(
              appBar: AppBar(
                title: Text(widget.api.branchName ?? s.get('appTitle')),
                backgroundColor: Colors.orange.shade700,
                foregroundColor: Colors.white,
                actions: [
                  IconButton(
                    icon: const Icon(Icons.logout),
                    tooltip: s.get('logout'),
                    onPressed: () async {
                      await widget.api.logout();
                      setState(() => _loggedIn = false);
                    },
                  ),
                ],
              ),
              body: Column(
                children: [
                  Container(
                    width: double.infinity,
                    color: const Color(0xFF1F2937),
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                    child: const Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(Icons.fiber_manual_record, color: Colors.redAccent, size: 14),
                        SizedBox(width: 6),
                        Text(
                          'Ведётся постоянная запись экрана',
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ],
                    ),
                  ),
                  if (_pendingTasksCount > 0 && _tabIndex != 3)
                    Material(
                      color: Colors.red.shade600,
                      child: InkWell(
                        onTap: () => setState(() => _tabIndex = 3),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                          child: Row(
                            children: [
                              const Icon(Icons.notifications_active, color: Colors.white, size: 20),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Text(
                                  '${s.get('pendingTasksAlert')} $_pendingTasksCount',
                                  style: const TextStyle(
                                    color: Colors.white,
                                    fontWeight: FontWeight.w700,
                                    fontSize: 13,
                                  ),
                                ),
                              ),
                              const Icon(Icons.arrow_forward_ios, color: Colors.white, size: 14),
                            ],
                          ),
                        ),
                      ),
                    ),
                  Expanded(
                    child: IndexedStack(
                      index: _tabIndex,
                      children: [
                        SupplyOrdersScreen(api: widget.api, lang: _lang),
                        PosMenuScreen(api: widget.api, lang: _lang),
                        CashflowScreen(api: widget.api, lang: _lang),
                        TasksScreen(
                          api: widget.api,
                          lang: _lang,
                          onPendingCountChanged: (count) {
                            if (mounted && _pendingTasksCount != count) {
                              setState(() => _pendingTasksCount = count);
                            }
                          },
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              bottomNavigationBar: NavigationBar(
                selectedIndex: _tabIndex,
                onDestinationSelected: (idx) => setState(() => _tabIndex = idx),
                destinations: [
                  NavigationDestination(icon: const Icon(Icons.shopping_basket_outlined), label: s.get('supplyOrders')),
                  NavigationDestination(icon: const Icon(Icons.restaurant_menu), label: s.get('posMenu')),
                  NavigationDestination(icon: const Icon(Icons.point_of_sale_outlined), label: s.get('dailyCashflow')),
                  NavigationDestination(
                    icon: Badge(
                      isLabelVisible: _pendingTasksCount > 0,
                      label: Text('$_pendingTasksCount'),
                      child: const Icon(Icons.task_alt),
                    ),
                    label: s.get('tasks'),
                  ),
                ],
              ),
            ),
    );
  }
}
