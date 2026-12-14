import 'dart:typed_data';

import 'package:flutter/material.dart';

import '../services/api.dart';

/// Gambar dari endpoint API yang dilindungi token (foto disimpan privat di server).
class FotoApi extends StatefulWidget {
  final String path;
  final double height;

  const FotoApi(this.path, {super.key, required this.height});

  @override
  State<FotoApi> createState() => _FotoApiState();
}

class _FotoApiState extends State<FotoApi> {
  late final Future<Uint8List> _foto = Api.gambar(widget.path);

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: widget.height,
      width: double.infinity,
      child: FutureBuilder<Uint8List>(
        future: _foto,
        builder: (context, snap) {
          if (snap.hasData) return Image.memory(snap.data!, fit: BoxFit.cover);
          return ColoredBox(
            color: const Color(0xFFF0F4F8),
            child: Center(
              child: snap.hasError
                  ? const Icon(Icons.broken_image_outlined, color: Colors.grey)
                  : const CircularProgressIndicator(strokeWidth: 2),
            ),
          );
        },
      ),
    );
  }
}
