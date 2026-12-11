import './i18n'
import React from 'react'
import ReactDOM from 'react-dom/client'
import i18n from './i18n'
import { I18nextProvider } from 'react-i18next'
import { Provider } from 'react-redux'
import reduxPromise from 'redux-promise'
import { applyMiddleware, compose, createStore } from 'redux'
import { API_URL } from './db'
import './vendor'

import reducer from 'Reducer'
import { loggedIn } from './Actions/auth'
import { startWebMcp } from 'Services/webmcp'

import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import App from 'Components/App'
import Webedit from 'Components/Webedit'
import PublicGallery from 'Components/PublicGallery'
import AdminGallery from 'Components/AdminGallery'
import AdminUsers from 'Components/AdminUsers'

// Create Redux store with middleware and DevTools
export const store = createStore(
    reducer,
    compose(applyMiddleware(reduxPromise), window.__REDUX_DEVTOOLS_EXTENSION__ ? window.__REDUX_DEVTOOLS_EXTENSION__() : (f) => f)
)

// Register WebMCP tools before DOMContentLoaded so browser agents wait for them (see docs/webmcp.md).
void startWebMcp(store)

function renderApp(rootElement: HTMLElement) {
    const root = ReactDOM.createRoot(rootElement)

    root.render(
        <Provider store={store}>
            <BrowserRouter>
                <I18nextProvider i18n={i18n}>
                    <Routes>
                        <Route path="/" element={<App />}>
                            <Route index element={<Webedit />} />
                            <Route path=":animationId" element={<Webedit />} />
                            <Route path="gallery" element={<PublicGallery />} />
                            <Route path="gallery/admin" element={<AdminGallery />} />
                            <Route path="admin/users" element={<AdminUsers />} />
                            <Route path="*" element={<Navigate to="/" replace />} />
                        </Route>
                    </Routes>
                </I18nextProvider>
            </BrowserRouter>
        </Provider>
    )
}

async function restoreSession(): Promise<void> {
    try {
        const res = await fetch(`${API_URL}/user.php`, { credentials: 'include' })
        if (res.ok) {
            const user = await res.json()
            if (// Auto generated from flowToTs. Please clean me!
            user === null || user === undefined ? undefined : user.uid) {
                store.dispatch(loggedIn(user))
            }
        }
    } catch (error) {
        console.warn('Could not check user session:', error)
    }
}

async function initializeApp(): Promise<void> {
    const rootElement = document.getElementById('app')

    if (!(rootElement instanceof HTMLElement)) {
        throw new Error('App root element not found')
    }

    await restoreSession()
    renderApp(rootElement)
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        void initializeApp()
    })
} else {
    void initializeApp()
}
