export function createGlobalAppStore() {
	let loading = $state<string[]>([]);
	let requestForm = $state({ title: '', viewerName: '', isUrgent: false });

	return {
		get loading() {
			return loading;
		},
		get requestForm() {
			return requestForm;
		},
		setRequestForm(values: { title: string; viewerName: string; isUrgent: boolean }) {
			requestForm = { ...requestForm, ...values };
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

export function getRequestForm() {
	if (typeof window === 'undefined') return createGlobalAppStore().requestForm;
	store ??= createGlobalAppStore();
	return store.requestForm;
}

export function setRequestForm(values: { title: string; viewerName: string; isUrgent: boolean }) {
	store?.setRequestForm(values);
}

export function showLoader(id: string) {
	store!.showLoader(id);
}

export function hideLoader(id: string) {
	store?.hideLoader(id);
}
