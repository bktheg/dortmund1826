import { defineStore } from 'pinia'

// Permanent feature switch (`?preview=1` / `?preview=0`, remembered in localStorage) for testing new
// features. Keep it, also while no feature depends on it: it is not dead code.
export const usePreviewStore = defineStore({
    id: 'preview',
    state: () => ({
        preview: false
    }),
    actions: {
        init(search = window.location.search) {
            const params = new URLSearchParams(search)
            if (params.has('preview')) {
                if (params.get('preview') === '1') {
                    localStorage.setItem('preview', '1')
                    this.preview = true
                } else {
                    localStorage.removeItem('preview')
                    this.preview = false
                }
            } else {
                this.preview = localStorage.getItem('preview') === '1'
            }
        }
    }
})
