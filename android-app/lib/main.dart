import 'package:flutter/material.dart';
import 'api_service.dart';
import 'l10n.dart';
import 'screens/login_screen.dart';
import 'screens/supply_orders_screen.dart';
import 'screens/pos_menu_screen.dart';
import 'screens/cashflow_screen.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final api = ApiService();
  await api.init();
  final lang = await api.getSavedLang();
  runApp(ShawarmaBranchApp(api: api, initialLang: lang));
}

class ShawarmaBranchApp extends StatefulWidget {
  final ApiService api;
  final String initialLang;

  const ShawarmaBranchApp({super.key, required this.api, required this.initialLang});

  @override
  State<ShawarmaBranchApp> createState() => _ShawarmaBranchAppState();
}

class _ShawarmaBranchAppState extends State<ShawarmaBranchApp> {
  late String _lang;
  late bool _loggedIn;
  int _tabIndex = 0;

  @override
  void initState() {
    super.initState();
    _lang = widget.initialLang;
    _loggedIn = widget.api.token != null;
  }

  void _setLang(String newLang) {
    setState(() => _lang = newLang);
    widget.api.saveLang(newLang);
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
          textDirection: s.isRtl ? TextDirection.rtl : TextDirection.ltr,
          child: child!,
        );
      },
      home: !_loggedIn
          ? LoginScreen(
              api: widget.api,
              lang: _lang,
              onLangChanged: _setLang,
              onLoginSuccess: () => setState(() => _loggedIn = true),
            )
          : Scaffold(
              appBar: AppBar(
                title: Text(widget.api.branchName ?? s.get('appTitle')),
                backgroundColor: Colors.orange.shade700,
                foregroundColor: Colors.white,
                actions: [
                  PopupMenuButton<String>(
                    icon: const Icon(Icons.language),
                    onSelected: _setLang,
                    itemBuilder: (_) => const [
                      PopupMenuItem(value: 'ar', child: Text('العربية (AR)')),
                      PopupMenuItem(value: 'ru', child: Text('Русский (RU)')),
                      PopupMenuItem(value: 'en', child: Text('English (EN)')),
                    ],
                  ),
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
              body: IndexedStack(
                index: _tabIndex,
                children: [
                  SupplyOrdersScreen(api: widget.api, lang: _lang),
                  PosMenuScreen(api: widget.api, lang: _lang),
                  CashflowScreen(api: widget.api, lang: _lang),
                ],
              ),
              bottomNavigationBar: NavigationBar(
                selectedIndex: _tabIndex,
                onDestinationSelected: (idx) => setState(() => _tabIndex = idx),
                destinations: [
                  NavigationDestination(icon: const Icon(Icons.shopping_basket_outlined), label: s.get('supplyOrders')),
                  NavigationDestination(icon: const Icon(Icons.restaurant_menu), label: s.get('posMenu')),
                  NavigationDestination(icon: const Icon(Icons.point_of_sale_outlined), label: s.get('dailyCashflow')),
                ],
              ),
            ),
    );
  }
}
