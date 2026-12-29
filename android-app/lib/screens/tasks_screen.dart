import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../api_service.dart';
import '../l10n.dart';

class TasksScreen extends StatefulWidget {
  final ApiService api;
  final String lang;
  final ValueChanged<int> onPendingCountChanged;

  const TasksScreen({
    super.key,
    required this.api,
    required this.lang,
    required this.onPendingCountChanged,
  });

  @override
  State<TasksScreen> createState() => _TasksScreenState();
}

class _TasksScreenState extends State<TasksScreen> {
  static const _channel = MethodChannel('com.shawarma/notifications');

  List<dynamic> _tasks = [];
  bool _loading = true;
  String? _completingId;
  Timer? _pollTimer;
  Timer? _reminderTimer;
  int _currentIntervalMinutes = 15;

  @override
  void initState() {
    super.initState();
    _loadTasks(notifyIfPending: true);
    _pollTimer = Timer.periodic(const Duration(seconds: 45), (_) {
      _loadTasks(notifyIfPending: false);
    });
  }

  @override
  void dispose() {
    _pollTimer?.cancel();
    _reminderTimer?.cancel();
    super.dispose();
  }

  Future<void> _showNotification(List<dynamic> pending) async {
    final titles = pending.map((t) => t['title']?.toString() ?? '').where((s) => s.isNotEmpty).take(3).join(', ');
    final body = pending.length > 3
        ? '$titles и ещё ${pending.length - 3}'
        : titles;
    try {
      await _channel.invokeMethod('showPersistentTaskNotification', {
        'title': 'Ежедневные задачи (${pending.length})',
        'body': body.isEmpty ? 'Есть невыполненные задачи' : body,
      });
    } catch (_) {}
  }

  Future<void> _cancelNotification() async {
    try {
      await _channel.invokeMethod('cancelTaskNotification');
    } catch (_) {}
  }

  void _configureReminderTimer(List<dynamic> pending) {
    if (pending.isEmpty) {
      _reminderTimer?.cancel();
      _reminderTimer = null;
      _cancelNotification();
      return;
    }

    int minInterval = 15;
    for (final t in pending) {
      final interval = int.tryParse(t['reminderIntervalMinutes']?.toString() ?? '') ?? 15;
      if (interval > 0 && interval < minInterval) {
        minInterval = interval;
      }
    }

    if (_reminderTimer == null || _currentIntervalMinutes != minInterval) {
      _reminderTimer?.cancel();
      _currentIntervalMinutes = minInterval;
      _reminderTimer = Timer.periodic(Duration(minutes: minInterval), (_) async {
        final currentPending = _tasks.where((t) => t['completedToday'] != true).toList();
        if (currentPending.isNotEmpty) {
          await _showNotification(currentPending);
          HapticFeedback.vibrate();
          SystemSound.play(SystemSoundType.alert);
        }
      });
    }
  }

  Future<void> _loadTasks({bool notifyIfPending = false}) async {
    try {
      final data = await widget.api.fetchTodayTasks();
      final list = (data['tasks'] as List?) ?? [];
      final pending = list.where((t) => t['completedToday'] != true).toList();

      if (!mounted) return;
      setState(() {
        _tasks = list;
        _loading = false;
      });
      widget.onPendingCountChanged(pending.length);
      _configureReminderTimer(pending);

      if (pending.isNotEmpty && notifyIfPending) {
        await _showNotification(pending);
        HapticFeedback.vibrate();
        SystemSound.play(SystemSoundType.alert);
      } else if (pending.isNotEmpty) {
        await _showNotification(pending);
      }
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _completeTask(String taskId) async {
    setState(() => _completingId = taskId);
    try {
      await widget.api.completeTask(taskId);
      HapticFeedback.mediumImpact();
      await _loadTasks(notifyIfPending: false);
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
        );
      }
    } finally {
      if (mounted) setState(() => _completingId = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings(widget.lang);
    if (_loading) {
      return const Center(child: CircularProgressIndicator());
    }

    if (_tasks.isEmpty) {
      return RefreshIndicator(
        onRefresh: () => _loadTasks(notifyIfPending: false),
        child: ListView(
          children: [
            const SizedBox(height: 120),
            Icon(Icons.task_alt, size: 64, color: Colors.grey.shade400),
            const SizedBox(height: 12),
            Center(
              child: Text(
                s.get('noTasks'),
                style: TextStyle(fontSize: 16, color: Colors.grey.shade600),
              ),
            ),
          ],
        ),
      );
    }

    return RefreshIndicator(
      onRefresh: () => _loadTasks(notifyIfPending: false),
      child: ListView.builder(
        padding: const EdgeInsets.all(14),
        itemCount: _tasks.length,
        itemBuilder: (context, index) {
          final task = _tasks[index];
          final id = task['id'].toString();
          final title = task['title']?.toString() ?? '';
          final desc = task['description']?.toString() ?? '';
          final interval = task['reminderIntervalMinutes']?.toString() ?? '15';
          final completed = task['completedToday'] == true;
          final completedAtRaw = task['completedAt']?.toString();
          String completedTime = '';
          if (completedAtRaw != null) {
            final dt = DateTime.tryParse(completedAtRaw)?.toLocal();
            if (dt != null) {
              completedTime =
                  '${dt.hour.toString().padLeft(2, '0')}:${dt.minute.toString().padLeft(2, '0')}';
            }
          }

          return Card(
            elevation: 0,
            margin: const EdgeInsets.only(bottom: 12),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(14),
              side: BorderSide(
                color: completed ? Colors.green.shade200 : Colors.orange.shade300,
                width: 1.5,
              ),
            ),
            color: completed ? Colors.green.shade50 : Colors.white,
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Icon(
                        completed ? Icons.check_circle : Icons.notifications_active,
                        color: completed ? Colors.green.shade700 : Colors.orange.shade700,
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          title,
                          style: TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w700,
                            decoration: completed ? TextDecoration.lineThrough : null,
                            color: completed ? Colors.green.shade900 : const Color(0xFF1F2937),
                          ),
                        ),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                        decoration: BoxDecoration(
                          color: completed ? Colors.green.shade100 : Colors.orange.shade100,
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: Text(
                          completed
                              ? '${s.get('taskCompleted')}${completedTime.isNotEmpty ? ' ($completedTime)' : ''}'
                              : '${s.get('reminderEvery')} $interval ${s.get('minutesShort')}',
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                            color: completed ? Colors.green.shade800 : Colors.orange.shade900,
                          ),
                        ),
                      ),
                    ],
                  ),
                  if (desc.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    Text(
                      desc,
                      style: TextStyle(
                        fontSize: 14,
                        color: Colors.grey.shade700,
                      ),
                    ),
                  ],
                  if (!completed) ...[
                    const SizedBox(height: 12),
                    SizedBox(
                      width: double.infinity,
                      child: FilledButton.icon(
                        onPressed: _completingId == id ? null : () => _completeTask(id),
                        style: FilledButton.styleFrom(
                          backgroundColor: const Color(0xFFEA580C),
                          padding: const EdgeInsets.symmetric(vertical: 12),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(10),
                          ),
                        ),
                        icon: _completingId == id
                            ? const SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                              )
                            : const Icon(Icons.check),
                        label: Text(
                          s.get('completeTask'),
                          style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15),
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}
