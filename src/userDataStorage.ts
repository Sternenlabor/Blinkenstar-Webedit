type UserDataStorage = Pick<Storage, 'getItem' | 'setItem' | 'clear'>

// Logging out or deleting everything removes the user's data from this browser.
// Only the listed UI preferences are kept; anything else is cleared, including keys added later.
export function clearUserData(storage: UserDataStorage, preferenceKeys: readonly string[]): void {
    const preferences = preferenceKeys.map((key) => ({ key, value: storage.getItem(key) }))

    storage.clear()

    preferences.forEach(({ key, value }) => {
        if (value !== null) {
            storage.setItem(key, value)
        }
    })
}
