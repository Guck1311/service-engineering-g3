// Global styles: our Bootstrap theme (SCSS) and the Bootstrap icon font.
import './styles/main.scss'
import 'bootstrap-icons/font/bootstrap-icons.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'

import { keycloak } from './keycloak'

import App from './App.vue'
import { errorHandling } from './plugins/error-handling'
import router from './router'

// Log in first: redirects to Keycloak if there is no session, and only continues
// once a valid token exists. Everything below may call the API.
await keycloak.init({ onLoad: 'login-required', pkceMethod: 'S256' })

const app = createApp(App)

app.use(createPinia())
app.use(router)
// After Pinia: the error handlers show their messages through the notifications store.
app.use(errorHandling, { router })

app.mount('#app')
