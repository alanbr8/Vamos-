import 'package:flutter/material.dart';

import 'legal_screen.dart';

/// Las cuatro declaraciones obligatorias; avisa cuando todas están marcadas.
class LegalConsents extends StatefulWidget {
  const LegalConsents({super.key, required this.onChanged, this.enabled = true});
  final ValueChanged<bool> onChanged;
  final bool enabled;
  @override
  State<LegalConsents> createState() => _LegalConsentsState();
}

class _LegalConsentsState extends State<LegalConsents> {
  static const _labels = [
    'Declaro tener 18 años o más',
    'Acepto los Términos y Condiciones',
    'Acepto la Política de Privacidad y tratamiento de mis datos',
    'Autorizo el uso de mi ubicación para buscar, coordinar y realizar viajes',
  ];
  final _checked = List.filled(_labels.length, false);

  Widget _link(String label, LegalSection section) => Align(
    alignment: Alignment.centerLeft,
    child: TextButton.icon(
      onPressed: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => LegalScreen(initialSection: section))),
      icon: const Icon(Icons.description_outlined),
      label: Text(label),
    ),
  );

  @override
  Widget build(BuildContext context) => Column(
    children: [
      for (var i = 0; i < _labels.length; i++) ...[
        CheckboxListTile(
          contentPadding: EdgeInsets.zero,
          value: _checked[i],
          onChanged: !widget.enabled ? null : (value) {
            setState(() => _checked[i] = value ?? false);
            widget.onChanged(_checked.every((item) => item));
          },
          title: Text(_labels[i]),
          subtitle: i == 3 ? const Text('El seguimiento en vivo solo se activa durante un viaje cuando lo inicias.') : null,
          controlAffinity: ListTileControlAffinity.leading,
        ),
        if (i == 1) _link('LEER TÉRMINOS Y CONDICIONES', LegalSection.terms),
        if (i == 2) _link('LEER POLÍTICA DE PRIVACIDAD', LegalSection.privacy),
      ],
    ],
  );
}
