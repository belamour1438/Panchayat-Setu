import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;

// Use http://localhost:5000/api for Chrome/Web/Desktop
// Use http://10.0.2.2:5000/api if running on an Android Emulator
const String apiBase = 'http://localhost:5000/api';

const Color bg = Color(0xFFF7F7F5);
const Color ink = Color(0xFF111214);
const Color mute = Color(0xFF55575C);
const Color line = Color(0xFFD6D7D3);
const Color blue = Color(0xFF2D5BFF);
const Color bsoft = Color(0xFFE8EDFF);
const Color red = Color(0xFFB8371F);

void main() {
  runApp(const PanchayatSetuApp());
}

class PanchayatSetuApp extends StatelessWidget {
  const PanchayatSetuApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Panchayat Setu',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        scaffoldBackgroundColor: bg,
        colorScheme: ColorScheme.fromSeed(seedColor: blue, surface: bg),
        useMaterial3: true,
        fontFamily: 'Roboto',
      ),
      home: const CitizenHomeShell(),
    );
  }
}

class CitizenHomeShell extends StatefulWidget {
  const CitizenHomeShell({super.key});

  @override
  State<CitizenHomeShell> createState() => _CitizenHomeShellState();
}

class _CitizenHomeShellState extends State<CitizenHomeShell> {
  int _tab = 0; // 0=Schemes, 1=Report, 2=Track, 3=Works
  String _lang = 'en'; // 'en' | 'hi' | 'bn' | 'ne'

  List<dynamic> _schemes = [];
  List<dynamic> _works = [];
  bool _loading = true;
  String? _error;

  // Report form
  String _category = 'Work quality';
  final _descCtrl = TextEditingController();
  String? _lastCode;
  bool _submitting = false;

  // Track form
  final _trackCtrl = TextEditingController();
  Map<String, dynamic>? _tracked;
  String? _trackError;

  final List<String> _cats = const [
    'Work quality',
    'Work not started',
    'Scheme money not received',
    'Water supply',
    'Roads, drains, lights',
    'Something else',
  ];

  final Map<String, Map<String, String>> _ui = const {
    'en': {'schemes': 'Schemes', 'report': 'Report', 'track': 'Track', 'works': 'Works', 'hi': 'Namaste'},
    'hi': {'schemes': 'योजनाएँ', 'report': 'शिकायत', 'track': 'ट्रैक', 'works': 'काम', 'hi': 'नमस्ते'},
    'bn': {'schemes': 'প্রকল্প', 'report': 'অভিযোগ', 'track': 'ট্র্যাক', 'works': 'কাজ', 'hi': 'নমস্কার'},
    'ne': {'schemes': 'योजना', 'report': 'उजुरी', 'track': 'ट्र्याक', 'works': 'काम', 'hi': 'नमस्ते'},
  };

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final sRes = await http.get(Uri.parse('$apiBase/schemes'));
      final wRes = await http.get(Uri.parse('$apiBase/works'));
      setState(() {
        _schemes = jsonDecode(sRes.body) as List<dynamic>;
        _works = jsonDecode(wRes.body) as List<dynamic>;
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = 'Could not reach backend at $apiBase. Make sure node index.js is running.';
        _loading = false;
      });
    }
  }

  Future<void> _submitComplaint() async {
    final text = _descCtrl.text.trim();
    if (text.length < 10) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please write at least 10 characters about the problem.')),
      );
      return;
    }
    setState(() => _submitting = true);
    try {
      final res = await http.post(
        Uri.parse('$apiBase/complaints'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({'category': _category, 'description': text}),
      );
      final data = jsonDecode(res.body) as Map<String, dynamic>;
      setState(() {
        _lastCode = data['code']?.toString();
        _trackCtrl.text = _lastCode ?? '';
        _descCtrl.clear();
        _submitting = false;
      });
    } catch (e) {
      setState(() => _submitting = false);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Failed to submit. Check backend connection.')),
        );
      }
    }
  }

  Future<void> _trackComplaint() async {
    final code = _trackCtrl.text.trim().toUpperCase();
    if (code.isEmpty) return;
    setState(() {
      _trackError = null;
      _tracked = null;
    });
    try {
      final res = await http.get(Uri.parse('$apiBase/complaints/$code'));
      if (res.statusCode == 404) {
        setState(() => _trackError = 'No complaint found with code $code.');
      } else {
        setState(() => _tracked = jsonDecode(res.body) as Map<String, dynamic>);
      }
    } catch (e) {
      setState(() => _trackError = 'Could not connect to backend.');
    }
  }

  String _schemeText(Map<String, dynamic> s) {
    final tr = s['translations'];
    if (_lang != 'en' && tr is Map && tr[_lang] != null && tr[_lang].toString().isNotEmpty) {
      return tr[_lang].toString();
    }
    return (s['description_en'] ?? '').toString();
  }

  @override
  Widget build(BuildContext context) {
    final t = _ui[_lang]!;
    return Scaffold(
      appBar: AppBar(
        backgroundColor: ink,
        foregroundColor: Colors.white,
        title: Row(
          children: [
            Container(
              width: 28,
              height: 28,
              color: blue,
              child: const Icon(Icons.account_balance, color: Colors.white, size: 18),
            ),
            const SizedBox(width: 10),
            const Text('Panchayat Setu', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 18)),
          ],
        ),
        actions: [
          IconButton(icon: const Icon(Icons.refresh), onPressed: _loadData),
        ],
      ),
      body: _tab == 0
          ? _buildSchemes(t)
          : _tab == 1
              ? _buildReport()
              : _tab == 2
                  ? _buildTrack()
                  : _buildWorks(),
      bottomNavigationBar: NavigationBar(
        backgroundColor: Colors.white,
        indicatorColor: bsoft,
        selectedIndex: _tab,
        onDestinationSelected: (i) => setState(() => _tab = i),
        destinations: [
          NavigationDestination(icon: const Icon(Icons.description_outlined), label: t['schemes']!),
          NavigationDestination(icon: const Icon(Icons.shield_outlined), label: t['report']!),
          NavigationDestination(icon: const Icon(Icons.search), label: t['track']!),
          NavigationDestination(icon: const Icon(Icons.construction), label: t['works']!),
        ],
      ),
    );
  }

  Widget _buildLangBar() {
    const langs = [['en', 'English'], ['hi', 'हिन्दी'], ['bn', 'বাংলা'], ['ne', 'नेपाली']];
    return Wrap(
      spacing: 14,
      children: langs.map((l) {
        final on = _lang == l[0];
        return InkWell(
          onTap: () => setState(() => _lang = l[0]),
          child: Container(
            padding: const EdgeInsets.symmetric(vertical: 6),
            decoration: BoxDecoration(
              border: Border(bottom: BorderSide(color: on ? ink : Colors.transparent, width: 2)),
            ),
            child: Text(l[1], style: TextStyle(color: on ? ink : mute, fontWeight: on ? FontWeight.w600 : FontWeight.w400)),
          ),
        );
      }).toList(),
    );
  }

  Widget _buildSchemes(Map<String, String> t) {
    if (_loading) return const Center(child: CircularProgressIndicator());
    if (_error != null) return Center(child: Padding(padding: const EdgeInsets.all(24), child: Text(_error!, style: const TextStyle(color: red))));
    return RefreshIndicator(
      onRefresh: _loadData,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          _buildLangBar(),
          const SizedBox(height: 16),
          Text(t['hi']!, style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w600, color: ink)),
          const Text('Ward 7 · Pilot Gram Panchayat', style: TextStyle(color: mute)),
          const SizedBox(height: 18),
          const Divider(color: ink, thickness: 1.5),
          if (_schemes.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 24),
              child: Text('No schemes published yet. Post one from the Officer Web Portal!', style: TextStyle(color: mute)),
            ),
          ..._schemes.map((raw) {
            final s = raw as Map<String, dynamic>;
            return Container(
              padding: const EdgeInsets.symmetric(vertical: 14),
              decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: line))),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(s['name']?.toString() ?? '', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
                  if ((s['benefit'] ?? '').toString().isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.only(top: 2),
                      child: Text(s['benefit'].toString(), style: const TextStyle(color: blue, fontWeight: FontWeight.w600, fontSize: 13)),
                    ),
                  const SizedBox(height: 6),
                  Text(_schemeText(s), style: const TextStyle(color: mute)),
                ],
              ),
            );
          }),
        ],
      ),
    );
  }

  Widget _buildReport() {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Text('Report a problem', style: TextStyle(fontSize: 26, fontWeight: FontWeight.w600)),
        const SizedBox(height: 8),
        Container(
          padding: const EdgeInsets.only(left: 12),
          decoration: const BoxDecoration(border: Border(left: BorderSide(color: blue, width: 2))),
          child: const Text('Your name and phone number are never stored. Officers see only the problem and a random code.'),
        ),
        const SizedBox(height: 20),
        if (_lastCode != null) ...[
          Container(
            padding: const EdgeInsets.all(20),
            color: ink,
            child: Column(
              children: [
                const Text('Your tracking code', style: TextStyle(color: Color(0xFFC9CAD0))),
                const SizedBox(height: 6),
                Text(_lastCode!, style: const TextStyle(color: Color(0xFF8FA6FF), fontSize: 30, fontWeight: FontWeight.w700, letterSpacing: 1.5)),
                const SizedBox(height: 8),
                TextButton(
                  onPressed: () {
                    setState(() => _tab = 2);
                    _trackComplaint();
                  },
                  child: const Text('Track it now', style: TextStyle(color: Colors.white)),
                ),
              ],
            ),
          ),
          const SizedBox(height: 20),
        ],
        const Text('What is it about?', style: TextStyle(fontWeight: FontWeight.w600)),
        const SizedBox(height: 8),
        DropdownButtonFormField<String>(
          value: _category,
          decoration: const InputDecoration(border: OutlineInputBorder(), filled: true, fillColor: Colors.white),
          items: _cats.map((c) => DropdownMenuItem(value: c, child: Text(c))).toList(),
          onChanged: (v) => setState(() => _category = v!),
        ),
        const SizedBox(height: 16),
        const Text('Tell us what you saw', style: TextStyle(fontWeight: FontWeight.w600)),
        const SizedBox(height: 8),
        TextField(
          controller: _descCtrl,
          maxLines: 4,
          decoration: const InputDecoration(
            hintText: 'Describe the problem only (no names or phone numbers)...',
            border: OutlineInputBorder(),
            filled: true,
            fillColor: Colors.white,
          ),
        ),
        const SizedBox(height: 16),
        SizedBox(
          height: 48,
          child: FilledButton(
            style: FilledButton.styleFrom(backgroundColor: blue, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(2))),
            onPressed: _submitting ? null : _submitComplaint,
            child: Text(_submitting ? 'Sending...' : 'Send without my name', style: const TextStyle(fontWeight: FontWeight.w600)),
          ),
        ),
      ],
    );
  }

  Widget _buildTrack() {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Text('Track a complaint', style: TextStyle(fontSize: 26, fontWeight: FontWeight.w600)),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _trackCtrl,
                decoration: const InputDecoration(
                  hintText: 'PS-XXXX-00',
                  border: OutlineInputBorder(),
                  filled: true,
                  fillColor: Colors.white,
                ),
              ),
            ),
            const SizedBox(width: 8),
            SizedBox(
              height: 54,
              child: FilledButton(
                style: FilledButton.styleFrom(backgroundColor: ink, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(2))),
                onPressed: _trackComplaint,
                child: const Text('Find'),
              ),
            ),
          ],
        ),
        const SizedBox(height: 16),
        if (_trackError != null) Text(_trackError!, style: const TextStyle(color: red)),
        if (_tracked != null) ...[
          const Divider(color: ink),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(_tracked!['code'] ?? '', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
              Text((_tracked!['status'] ?? 'new').toString().toUpperCase(), style: const TextStyle(color: blue, fontWeight: FontWeight.w600)),
            ],
          ),
          const SizedBox(height: 8),
          Text(_tracked!['category'] ?? '', style: const TextStyle(fontWeight: FontWeight.w600)),
          const SizedBox(height: 4),
          Text(_tracked!['description'] ?? '', style: const TextStyle(color: mute)),
          const SizedBox(height: 16),
          const Text('Updates', style: TextStyle(fontWeight: FontWeight.w600)),
          const SizedBox(height: 8),
          ...((_tracked!['log'] as List<dynamic>?) ?? []).map((entry) {
            final l = entry as Map<String, dynamic>;
            return Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Text('• [${l['actor']}] ${l['message']}'),
            );
          }),
        ],
      ],
    );
  }

  Widget _buildWorks() {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Text('Works near me', style: TextStyle(fontSize: 26, fontWeight: FontWeight.w600)),
        const SizedBox(height: 12),
        const Divider(color: ink),
        if (_works.isEmpty)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 20),
            child: Text('No public works loaded yet.', style: TextStyle(color: mute)),
          ),
        ..._works.map((raw) {
          final w = raw as Map<String, dynamic>;
          final prog = (w['progress'] is num) ? (w['progress'] as num).toDouble() : 0.0;
          return Container(
            padding: const EdgeInsets.symmetric(vertical: 14),
            decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: line))),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(w['name']?.toString() ?? '', style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 16)),
                const SizedBox(height: 6),
                LinearProgressIndicator(value: (prog / 100).clamp(0, 1), color: blue, backgroundColor: line),
                const SizedBox(height: 6),
                Text('${w['progress']}% done · ${w['budget'] ?? ''}', style: const TextStyle(color: mute, fontSize: 13)),
              ],
            ),
          );
        }),
      ],
    );
  }
}