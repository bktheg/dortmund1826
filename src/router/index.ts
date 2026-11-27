import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: HomeView
    },
    {
      path: '/quellen',
      name: 'quellen',
      component: () => import('../views/QuellenView.vue')
    },
    {
      path: '/search/:type?/:term?/:filter?',
      name: 'search',
      component: () => import('../views/SearchView.vue')
    },
    {
      path: '/mutterrolle/:gemeinde/:artikelNr',
      name: 'mutterrolle',
      component: () => import('../views/MutterrolleView.vue')
    },
    {
      path: '/parzelle/:gemeinde/:flur/:nr',
      name: 'parzelle',
      component: () => import('../views/ParzelleView.vue')
    },
    {
      path: '/haeuserbuch/:gemeinde/:id',
      name: 'haeuserbuch',
      component: () => import('../views/HaeuserbuchView.vue')
    },
    {
      path: '/layer/:layername/info',
      name: 'layer-info',
      component: () => import('../views/LayerInfoView.vue')
    },
    {
      path: '/layer/:layername/addressdata/by-gewerbetype/:gewerbetype',
      name: 'layer-gewerbetype',
      component: () => import('../views/LayerGewerbeTypeView.vue')
    },
    {
      path: '/layer/:layername/addressdata/by-streetname/:streetname',
      name: 'layer-street',
      component: () => import('../views/LayerStreetView.vue')
    },
    {
      path: '/layer/:layername/:addr',
      name: 'layer-details',
      component: () => import('../views/LayerDetailsView.vue')
    },
    {
      path: '/:typ([a-z])/:id',
      name: 'admin-start',
      component: () => import('../views/AdminStartView.vue')
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('../views/NotFoundView.vue')
    }
  ]
})

export default router
