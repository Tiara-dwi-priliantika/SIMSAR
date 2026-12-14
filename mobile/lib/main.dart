import 'package:flutter/material.dart';

import 'utils/app_theme.dart';
import 'screens/auth/login_screen.dart';
import 'screens/splash_screen.dart';
import 'services/api.dart';

final navigatorKey = GlobalKey<NavigatorState>();

void main() {
  // Token kedaluwarsa dan tidak bisa diperbarui: kembali ke halaman login.
  Api.onSesiHabis = () => navigatorKey.currentState?.pushAndRemoveUntil(
    MaterialPageRoute(builder: (_) => const LoginScreen()),
    (_) => false,
  );
  runApp(const SimSarApp());
}

class SimSarApp extends StatelessWidget {
  const SimSarApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      navigatorKey: navigatorKey,
      debugShowCheckedModeBanner: false,
      title: 'SIMSAR',

      // Menggunakan tema SIMSAR
      theme: AppTheme.lightTheme,

      // Halaman pertama yang dibuka
      home: const SplashScreen(),
    );
  }
}
