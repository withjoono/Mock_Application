import { test, expect, Page } from '@playwright/test';

const season = { id: 21, year: 2027, seasonType: 'JUNGSI', title: '2027학년도 정시', isActive: true, isOpen: true, maxSlots: 3, openAt: '2026-11-01T00:00:00+09:00', closeAt: '2027-01-10T23:59:59+09:00' };
async function mockHub(page: Page, options: { noJungsi?: boolean; providerMismatch?: boolean } = {}) {
  await page.route('**/mock-application/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    let data: unknown = [];
    if (path.endsWith('/seasons')) data = options.noJungsi ? [{ ...season, seasonType: 'SUSI' }] : [{ ...season, id: 20, seasonType: 'SUSI' }, season];
    else if (path.endsWith('/search/jungsi')) data = [{ id: 8, dataYear: 2027, universityName: '테스트대학교', recruitmentName: '경영학과', admissionName: '일반전형', gunType: '가', recruitmentNumber: 20 }];
    else if (path.endsWith('/preview')) data = { open: true, preview: true, applicantCount: 60, scoredApplicantCount: 50, recruitmentNumber: 20, competitionRatio: 3, myRank: 12, initialPassRank: 20, expectedAdditionalPassRank: 30, distribution: [{ binStart: 500, binEnd: 600, count: 20 }] };
    else if (path.endsWith('/my')) data = { applications: [], season, maxSlots: 3 };
    await route.fulfill({ json: { success: true, data } });
  });
  await page.route('**/auth/**', async (route) => {
    if (route.request().url().endsWith('/login/email') && options.providerMismatch) {
      await route.fulfill({ status: 400, json: { message: '간편 로그인 계정이 존재합니다.' } }); return;
    }
    const data = route.request().url().endsWith('/me') ? { id: 'test', nickname: '테스터', email: 'student@example.com' } : { accessToken: 'test-access', refreshToken: 'test-refresh' };
    await route.fulfill({ json: { success: true, data } });
  });
}

test('첫 화면에서 바로 정시 가·나·다군을 체험하고 결과를 확인한다', async ({ page }) => {
  await mockHub(page);
  await page.goto('/');
  await expect(page.getByText('나의 점수, 다음 가능성.')).toBeVisible();
  await expect(page.getByText('가군 대학 선택')).toBeVisible();
  await expect(page.getByText('나군 대학 선택')).toBeVisible();
  await expect(page.getByText('다군 대학 선택')).toBeVisible();
  await expect(page.getByText('T수시', { exact: true })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/redesign-jungsi.png', fullPage: true });
  await page.getByText('가군 대학 선택').click();
  await expect(page.getByLabel('내 환산점수', { exact: true })).toHaveCount(0);
  await page.getByLabel('대학·모집단위', { exact: true }).fill('테스트');
  await page.getByRole('button', { name: '검색', exact: true }).click();
  await page.getByText('테스트대학교').click();
  await page.getByLabel('내 환산점수', { exact: true }).fill('550');
  await page.screenshot({ path: 'test-results/redesign-form.png', fullPage: true });
  await page.getByRole('button', { name: '합격예측 보기', exact: true }).click();
  await expect(page.getByText('12등', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '합격예측 보기', exact: true })).toBeHidden();
  await page.getByText('실시간 경쟁률', { exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/redesign-result.png', fullPage: true });
});

test('구글 계정을 이메일로 로그인하면 올바른 경로를 안내하고 회원가입 화면으로 이동한다', async ({ page }) => {
  await mockHub(page, { providerMismatch: true });
  await page.goto('/');
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await page.getByLabel('이메일', { exact: true }).fill('google-user@example.com');
  await page.getByLabel('비밀번호', { exact: true }).fill('not-a-real-password');
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await expect(page.getByText('Google로 가입한 계정입니다. Google로 계속하기를 눌러주세요.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Google로 계속하기', exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/redesign-login.png', fullPage: true });
  await page.getByRole('button', { name: '회원가입', exact: true }).click();
  await expect(page.getByRole('button', { name: '이메일로 회원가입', exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/redesign-register.png', fullPage: true });
});

test('이메일 로그인 후 정시 화면으로 복귀하고 계정 메뉴에서 탈퇴를 제공한다', async ({ page }) => {
  await mockHub(page);
  await page.goto('/');
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await page.getByLabel('이메일', { exact: true }).fill('student@example.com');
  await page.getByLabel('비밀번호', { exact: true }).fill('test-password');
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await expect(page.getByText('나의 점수, 다음 가능성.')).toBeVisible();
  await page.getByRole('button', { name: '내 계정', exact: true }).click();
  await expect(page.getByRole('button', { name: '회원 탈퇴', exact: true })).toBeVisible();
});

test('정시 시즌이 없으면 다른 시즌이나 데모로 넘어가지 않는다', async ({ page }) => {
  await mockHub(page, { noJungsi: true });
  await page.goto('/');
  await expect(page.getByText('정시 시즌을 준비하고 있어요')).toBeVisible();
  await expect(page.getByRole('button', { name: '다시 불러오기' })).toBeVisible();
  await expect(page.getByText('가군 대학 선택')).toHaveCount(0);
});
