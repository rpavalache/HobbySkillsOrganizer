import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'

// jsdom has no object URL support; stub so components using it work in tests.
let urlCounter = 0
URL.createObjectURL = vi.fn(() => `blob:test/${++urlCounter}`)
URL.revokeObjectURL = vi.fn()
