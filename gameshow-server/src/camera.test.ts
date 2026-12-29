import { isCameraHost, toCamEmbedUrl, toCamLink, viewUrl } from 'gameshow-lib/camera';
import { expect, it } from 'vitest';

it('lässt als Kamera nur vdo.ninja und seinen Ausweichserver zu', () => {
	expect(isCameraHost('https://vdo.ninja')).toBe(true);
	expect(isCameraHost('https://cdn-backup.vdo.ninja')).toBe(true);
	for (const origin of [
		'http://vdo.ninja',
		'https://evilvdo.ninja',
		'https://vdo.ninja.example.com',
	]) {
		expect(isCameraHost(origin)).toBe(false);
	}
	expect(toCamLink('javascript:alert(1)//vdo.ninja')).toBeNull();
	expect(toCamEmbedUrl('https://vdo.ninja/?view=x')).toMatch(/^https:\/\/vdo\.ninja\/\?view=x&/);
});

it('fordert nur für die Bühne das scharfe Bild an', () => {
	const rate = (sharp: boolean) =>
		new URL(viewUrl({ id: 'a', password: 'b' }, true, sharp)).searchParams.get('videobitrate');
	expect(Number(rate(false))).toBeLessThan(Number(rate(true)) / 4);
});
