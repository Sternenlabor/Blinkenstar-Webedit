const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const animationInMenuSource = fs.readFileSync(path.join(__dirname, 'src', 'Components', 'AnimationInMenu.tsx'), 'utf8')
const menuSource = fs.readFileSync(path.join(__dirname, 'src', 'Components', 'Menu.tsx'), 'utf8')
const en = require('./src/i18n/en.json')
const de = require('./src/i18n/de.json')

test('animation menu keeps drag and delete controls as separate labelled actions', () => {
    assert.match(animationInMenuSource, /actions: \{ display: 'flex', alignItems: 'center', gap: 0 \}/)
    assert.match(animationInMenuSource, /deleteLabel: string/)
    assert.match(animationInMenuSource, /aria-label=\{deleteLabel\}/)
    assert.doesNotMatch(animationInMenuSource, /aria-label=\{dragHandleLabel\}[\s\S]*?edge="end"/)
    assert.match(menuSource, /deleteLabel=\{t\('menu\.delete_animation', \{ name: animation\.name \|\| animation\.text \|\| t\('animation\.animation'\) \}\)\}/)
    assert.equal(en.menu.delete_animation, 'Delete {{name}}')
    assert.equal(de.menu.delete_animation, '{{name}} löschen')
})

test('animation menu reserves the width of its action buttons so names truncate before them', () => {
    // MUI's `.MuiListItem-root > .MuiListItemButton-root { padding-right: 48px }` overrides an sx on the button,
    // so the reserved space has to be set from the ListItem with the same child selector.
    assert.match(
        animationInMenuSource,
        /item: \{ \[`& > \.\$\{listItemButtonClasses\.root\}`\]: \{ paddingRight: `\$\{ACTIONS_RESERVED_WIDTH\}px` \} \}/
    )
    assert.match(animationInMenuSource, /const ACTIONS_RESERVED_WIDTH = ACTIONS_RIGHT \+ 2 \* ACTION_BUTTON_SIZE \+ NAME_GAP/)
    assert.match(animationInMenuSource, /secondaryAction: \{ style: \{ right: ACTIONS_RIGHT \} \}/)
    assert.equal((animationInMenuSource.match(/sx=\{[^}]*style\.actionButton/g) || []).length, 2)
    assert.doesNotMatch(animationInMenuSource, /pr: 12/)
})
