import { describe, expect, it } from 'vitest';

import { createGlobalAppStore } from '../../lib/utils/global-app-store/index.svelte';

describe('global app store', () => {
	it('сохраняет лоадер, пока выполняется другая операция', () => {
		const store = createGlobalAppStore();

		store.showLoader('first');
		store.showLoader('second');
		store.hideLoader('first');

		expect(store.loading).toEqual(['second']);
	});

	it('изолирует состояние экземпляров стора', () => {
		const first = createGlobalAppStore();
		const second = createGlobalAppStore();

		first.showLoader('first');

		expect(first.loading).toEqual(['first']);
		expect(second.loading).toEqual([]);
	});
});
