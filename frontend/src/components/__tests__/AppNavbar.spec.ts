import { beforeEach, describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { routes } from '@/router'
import { collectionsService } from '@/services/collections.service'
import { usersService } from '@/services/users.service'
import { useCollectionStore } from '@/stores/collection'
import { fakeKeycloak, loginAs } from '@/test/fake-keycloak'
import AppNavbar from '../AppNavbar.vue'

vi.mock('@/services/users.service') // automock: every function becomes a vi.fn()
vi.mock('@/services/collections.service')

let pinia: Pinia

beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  localStorage.clear()
  vi.clearAllMocks()
  vi.mocked(usersService.me).mockResolvedValue({ id: 2, name: 'anna', role: 'USER' })
  vi.mocked(collectionsService.listOfUser).mockResolvedValue({
    data: [],
    meta: { page: 1, limit: 100, total: 0 },
  })
})

/** Mounts the navbar with our real route table, starting at `path`. */
async function mountNavbarAt(path: string) {
  // Memory history: no browser URL needed, ideal for tests.
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push(path)
  await router.isReady()
  return mount(AppNavbar, { global: { plugins: [router, pinia] } })
}

function activeLinks(wrapper: Awaited<ReturnType<typeof mountNavbarAt>>) {
  return wrapper.findAll('.nav-link.active').map((link) => link.text())
}

describe('AppNavbar', () => {
  it('renders the brand and the navigation entries', async () => {
    const wrapper = await mountNavbarAt('/catalogue')
    expect(wrapper.text()).toContain('Music Collection')
    expect(wrapper.findAll('.nav-link').map((l) => l.text())).toEqual([
      'Catalogue',
      'My collection',
      'All collections',
    ])
  })

  it('marks the section of the current page as active', async () => {
    expect(activeLinks(await mountNavbarAt('/catalogue'))).toEqual(['Catalogue'])
    expect(activeLinks(await mountNavbarAt('/catalogue/6'))).toEqual(['Catalogue'])
    // /collection must not match /collections and vice versa
    expect(activeLinks(await mountNavbarAt('/collection'))).toEqual(['My collection'])
    expect(activeLinks(await mountNavbarAt('/collections?userId=2'))).toEqual(['All collections'])
  })

  it('shows the collection size from the store as a badge', async () => {
    const wrapper = await mountNavbarAt('/catalogue')
    expect(wrapper.find('.nav-link .badge').exists()).toBe(false) // empty collection

    // Any component changing the store updates the navbar.
    useCollectionStore().entries.push({} as never, {} as never)
    await wrapper.vm.$nextTick()

    expect(wrapper.get('.nav-link .badge').text()).toBe('2')
  })

  it('shows the logged-in user without the admin badge for a normal user', async () => {
    const wrapper = await mountNavbarAt('/catalogue')

    expect(wrapper.text()).toContain('anna')
    expect(wrapper.find('.badge.text-bg-warning').exists()).toBe(false)
  })

  it('shows the admin badge for the ADMIN realm role', async () => {
    loginAs('admin', ['ADMIN'])
    const wrapper = await mountNavbarAt('/catalogue')

    expect(wrapper.text()).toContain('admin')
    expect(wrapper.get('.badge.text-bg-warning').text()).toBe('ADMIN')
  })

  it('logs out via Keycloak', async () => {
    const wrapper = await mountNavbarAt('/catalogue')
    const logout = wrapper.findAll('button').find((b) => b.text() === 'Logout')

    await logout!.trigger('click')

    expect(fakeKeycloak.logout).toHaveBeenCalled()
  })

  it('toggles the mobile menu via reactive state', async () => {
    const wrapper = await mountNavbarAt('/catalogue')
    const menu = wrapper.get('#main-nav')
    const toggler = wrapper.get('button.navbar-toggler')

    expect(menu.classes()).not.toContain('show')
    expect(toggler.attributes('aria-expanded')).toBe('false')

    await toggler.trigger('click') // await: wait until Vue has updated the DOM
    expect(menu.classes()).toContain('show')
    expect(toggler.attributes('aria-expanded')).toBe('true')

    await toggler.trigger('click')
    expect(menu.classes()).not.toContain('show')
  })
})
