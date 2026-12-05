export function createGlobalAppStore() {
	let loading = $state<string[]>([]);

	return {
		get loading() {
			return loading;
		},
		showLoader(id: string) {
			if (!loading.includes(id)) loading.push(id);
		},
		hideLoader(id: string) {
			loading = loading.filter((item) => item !== id);
		}
	};
}

type GlobalAppStore = ReturnType<typeof createGlobalAppStore>;

let store: GlobalAppStore | undefined;

export function setGlobalAppStore(value: GlobalAppStore) {
	store = value;
}

export function showLoader(id: string) {
	store!.showLoader(id);
}

export function hideLoader(id: string) {
	store?.hideLoader(id);
}
