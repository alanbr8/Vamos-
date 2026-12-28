import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vamos_app/screens/legal/legal_acceptance_screen.dart';
import 'package:vamos_app/screens/legal/legal_consents.dart';
import 'package:vamos_app/screens/legal/legal_screen.dart';

void main() {
  void tall(WidgetTester tester) {
    tester.view.physicalSize = const Size(1200, 3000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
  }

  testWidgets('exige las cuatro declaraciones', (tester) async {
    tall(tester);
    final values = <bool>[];
    await tester.pumpWidget(MaterialApp(home: Scaffold(body: SingleChildScrollView(child: LegalConsents(onChanged: values.add)))));
    final boxes = find.byType(CheckboxListTile);
    expect(boxes, findsNWidgets(4));
    for (var i = 0; i < 4; i++) {
      await tester.tap(boxes.at(i));
      await tester.pump();
    }
    expect(values, [false, false, false, true]);
    await tester.tap(boxes.first);
    expect(values.last, isFalse);
  });

  testWidgets('abre la política de privacidad desde el consentimiento', (tester) async {
    tall(tester);
    await tester.pumpWidget(MaterialApp(home: Scaffold(body: SingleChildScrollView(child: LegalConsents(onChanged: (_) {})))));
    await tester.tap(find.text('LEER POLÍTICA DE PRIVACIDAD'));
    await tester.pumpAndSettle();
    expect(find.textContaining(LegalScreen.version), findsWidgets);
  });

  testWidgets('una cuenta existente no puede saltar la aceptación', (tester) async {
    tall(tester);
    await tester.pumpWidget(const MaterialApp(home: LegalAcceptanceScreen()));
    final button = find.widgetWithText(ElevatedButton, 'ACEPTAR Y CONTINUAR');
    expect(tester.widget<ElevatedButton>(button).onPressed, isNull);
    expect(tester.widget<PopScope>(find.byWidgetPredicate((w) => w is PopScope)).canPop, isFalse);
    final boxes = find.byType(CheckboxListTile);
    for (var i = 0; i < 4; i++) {
      await tester.tap(boxes.at(i));
      await tester.pump();
    }
    expect(tester.widget<ElevatedButton>(button).onPressed, isNotNull);
  });
}
