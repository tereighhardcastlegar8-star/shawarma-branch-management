import 'package:flutter_test/flutter_test.dart';
import 'package:shawarma_branch_app/l10n.dart';

void main() {
  test('AppStrings supports AR, RU, and EN', () {
    expect(AppStrings('ar').isRtl, true);
    expect(AppStrings('ru').isRtl, false);
    expect(AppStrings('en').isRtl, false);
    expect(AppStrings('ar').get('sendOrder').isNotEmpty, true);
  });
}
