import 'package:flutter_test/flutter_test.dart';
import 'package:shawarma_branch_app/l10n.dart';

void main() {
  test('AppStrings uses Russian LTR', () {
    expect(AppStrings('ru').isRtl, false);
    expect(AppStrings('ru').get('sendOrder').isNotEmpty, true);
  });
}
