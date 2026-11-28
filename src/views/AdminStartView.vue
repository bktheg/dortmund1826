<script setup lang="ts">
import { inject, onBeforeUnmount, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { Emitter } from 'mitt'
import { useFlurStore } from '@/stores/flurStore'
import { adminBounds } from '@/utils/adminBounds'

const route = useRoute()
const router = useRouter()
const emitter = inject('emitter') as Emitter<any>
const flurStore = useFlurStore()

function untilLoaded(): Promise<void> {
    if (!flurStore.loading) {
        return Promise.resolve()
    }
    return new Promise(resolve => {
        const stop = watch(() => flurStore.loading, loading => {
            if (!loading) {
                stop()
                resolve()
            }
        })
    })
}

async function positionMap(typ: string, id: string, fullPath: string) {
    await flurStore.fetchFlure()
    await untilLoaded()

    if (router.currentRoute.value.fullPath !== fullPath) {
        return
    }

    const bounds = adminBounds(typ.toLowerCase(), id.toLowerCase(), flurStore.gemeinden)

    if (!bounds) {
        await leaveStartUrl()
        return
    }

    // Keep the start URL until the user moves/zooms the map themselves.
    stopWaiting()
    emitter.on('map-user-move', onUserMove)
    waiting = true
    emitter.emit('map-highlight-location', { location: bounds })
}

let waiting = false

function stopWaiting() {
    if (waiting) {
        emitter.off('map-user-move', onUserMove)
        waiting = false
    }
}

async function leaveStartUrl() {
    try {
        await router.replace({ name: 'home' })
    } catch (error) {
        console.error('Weiterleitung zur Startseite fehlgeschlagen', error)
    }
}

function onUserMove() {
    stopWaiting()
    if (route.name === 'admin-start') {
        leaveStartUrl()
    }
}

onBeforeUnmount(stopWaiting)

watch(() => route.fullPath, () => {
    stopWaiting()
    if (route.name !== 'admin-start') {
        return
    }
    positionMap(String(route.params.typ ?? ''), String(route.params.id ?? ''), route.fullPath)
}, { immediate: true })
</script>

<template>
</template>
