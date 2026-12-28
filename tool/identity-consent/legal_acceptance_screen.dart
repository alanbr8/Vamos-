import 'package:flutter/material.dart';

import '../../core/routes/app_routes.dart';
import '../../services/api_client.dart';
import '../../services/session_store.dart';
import 'legal_consents.dart';
import 'legal_screen.dart';

/// Pide la aceptación a las cuentas que todavía no la tienen registrada.
Future<void> requestLegalAcceptance(BuildContext context) async {
  if (!SessionStore.instance.isAuthenticated) return;
  try {
    final profile = await ApiClient.instance.profile();
    if (!context.mounted || profile['legalAccepted'] != false) return;
    await Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const LegalAcceptanceScreen()));
  } on ApiException {
    // Se vuelve a consultar la próxima vez que se abra el inicio.
  }
}

class LegalAcceptanceScreen extends StatefulWidget {
  const LegalAcceptanceScreen({super.key});
  @override
  State<LegalAcceptanceScreen> createState() => _LegalAcceptanceScreenState();
}

class _LegalAcceptanceScreenState extends State<LegalAcceptanceScreen> {
  bool complete = false;
  bool saving = false;
  bool accepted = false;

  Future<void> accept() async {
    setState(() => saving = true);
    try {
      await ApiClient.instance.acceptLegal(LegalScreen.versionId);
      if (!mounted) return;
      setState(() => accepted = true);
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) Navigator.pop(context);
      });
    } on ApiException catch (error) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.message)));
    } finally {
      if (mounted) setState(() => saving = false);
    }
  }

  Future<void> logout() async {
    await SessionStore.instance.clear();
    if (mounted) Navigator.pushNamedAndRemoveUntil(context, AppRoutes.welcome, (_) => false);
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: accepted,
    child: Scaffold(
      appBar: AppBar(title: const Text('Términos y privacidad'), automaticallyImplyLeading: false),
      body: ListView(
        padding: const EdgeInsets.all(24),
        children: [
          const Text('Para seguir usando Vamos!!, lee y acepta la versión vigente.'),
          const SizedBox(height: 12),
          LegalConsents(enabled: !saving, onChanged: (value) => setState(() => complete = value)),
          const SizedBox(height: 12),
          ElevatedButton(
            onPressed: complete && !saving ? accept : null,
            child: Text(saving ? 'GUARDANDO…' : 'ACEPTAR Y CONTINUAR'),
          ),
          TextButton(onPressed: saving ? null : logout, child: const Text('CERRAR SESIÓN')),
        ],
      ),
    ),
  );
}
