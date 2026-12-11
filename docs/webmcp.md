# WebMCP

The editor exposes its library to in-browser AI agents through [WebMCP](https://webmachinelearning.github.io/webmcp/). Agents can list, read, create, edit, reorder and delete texts and pixel animations, and open the transfer dialog. They work on the same Redux store as the user interface, so every change appears in the editor right away and is saved like a manual edit (localStorage, plus the server when logged in).

The code lives in [`src/Services/webmcp/`](../src/Services/webmcp/). `startWebMcp(store)` in [`src/index.tsx`](../src/index.tsx) registers the tools while the bundle runs, before `DOMContentLoaded`.

## Tools

| Tool | Annotations | Purpose |
| --- | --- | --- |
| `list_animations` | read-only | Library in transfer order, the open animation, limits and the used and free Blinkenstar memory. Long texts are shortened to 60 characters. |
| `get_animation` | read-only | One animation with full text, or its frames as 8 rows of `#` (on) and `.` (off), paged with `startFrame` and `frameCount` (max. 32). Defaults to the open animation. |
| `open_animation` | | Shows an animation in the editor. |
| `create_text_animation` | | New scrolling text. Same character rules as the text editor ([Characters](characters.md)): ASCII and the special characters of the Blinkenstar font (`ä`, `é`, `ß`, `€`, `♥`, `☺` ...) are kept, other letters with marks lose the mark, anything else is removed, max. 200 characters. The older spellings `\u0001`, `\u0002` and `\u0003` for the happy smiley, the sad smiley and the heart still work. |
| `create_pixel_animation` | | New pixel animation from 1 to 511 frames of 8 × 8 pixels. |
| `update_animation` | | Changes only the given fields: `name`, `text` (texts), `frames` (pixel animations, replaces all frames), `speed`, `delay`, `repeat`, `direction` (texts). |
| `move_animation` | | Moves an animation to a new position; the Blinkenstar plays them in this order. |
| `delete_animation` | `consequentialHint` | Deletes an animation, including the server copy. Agents must ask the user first. |
| `prepare_transfer` | | Opens the transfer dialog and returns `userActionRequired: true`. The audio transfer only starts when the user clicks "Transfer". Refuses a library that is too big for the Blinkenstar memory. |

All tools set `untrustedContentHint: true`, because their results contain names and texts written by users. Settings use the editor slider ranges: `speed` 0–15, `delay` 0–7.5 s in 0.5 steps, `repeat` 0–15 (0 = endless).

Every tool publishes an `outputSchema`. Tools do not throw on bad input. They return `{ "ok": false, "error": "…" }` so the agent sees the reason. Adjusted input, such as removed characters or rounded values, is listed in `warnings`. Creating or growing an animation that no longer fits into the Blinkenstar memory fails the same way, with the free bytes in the error (see [storage.md](storage.md)).

## Requirements

- **Chrome with WebMCP:** native support needs `chrome://flags/#enable-webmcp-testing` or a WebMCP [origin trial](https://developer.chrome.com/origintrials/#/register_trial/4163014905550602241) token for the deployed origin. The trial runs from Chrome 149 to 162.
- **Response headers:** [`src/.htaccess`](../src/.htaccess) and the webpack dev server send `Permissions-Policy: tools=(self)` and `Origin-Agent-Cluster: ?1`. On Apache this needs `mod_headers`.
- **Origin trial token:** `src/.htaccess` sends the token for `https://blinkenstar.sternenlabor.de`, valid until 30 March 2027 (registered on 11 December 2026). Chrome Stable 149–162 then exposes WebMCP on the live editor without a flag. A token covers exactly one HTTPS origin, and Chrome ignores tokens for other origins, so `https://www.blinkenstar.sternenlabor.de` and other hosts still need the flag. To cover another host, register a token for it and add another line; `add` keeps all tokens in the response:

  ```apache
  Header always add Origin-Trial "<token>"
  ```

  Renew the token in the [Origin Trials console](https://developer.chrome.com/origintrials/#/trials/my) before it expires. The trial ends with Chrome 162.

## Local development

`npm run dev` serves the editor at `http://127.0.0.1:8080`. Without native support, secure localhost pages load [`@w3c/webmcp-polyfill`](https://www.npmjs.com/package/@w3c/webmcp-polyfill) as a separate chunk. Tools can then be discovered and called from the DevTools console. Talking to a real browser agent still needs native support.

```js
const context = document.modelContext
const tools = await context.getTools()
const tool = tools.find(({ name }) => name === 'create_text_animation')
const result = JSON.parse(await context.executeTool(tool, { text: 'Hallo Sternenlabor', speed: 10 }))
console.log(result.animation)
```

Browser check on 11 December 2026 with `npm run dev` and the polyfill (built-in browser of the Claude desktop app, 800 × 600 viewport). `create_pixel_animation` added a two-frame smiley, opened it and `move_animation` put it first in the library:

![Pixel animation created through WebMCP, open in the editor](images/webmcp-pixel-animation.jpg)

`prepare_transfer` opened the transfer dialog. The transfer did not start until the user clicks "Transfer":

![Transfer dialog opened by prepare_transfer](images/webmcp-transfer-dialog.jpg)

To test with an agent, use the [webmcp-extension](https://github.com/GoogleChromeLabs/webmcp-extension) or the WebMCP panel in Chrome DevTools.

## API compatibility

The integration follows the Chrome WebMCP changes up to Chrome 160:

- Tools are registered on `document.modelContext`. `navigator.modelContext` is only used as a fallback for Chrome 149 and older preview builds; it gets MCP text content instead of structured results and no `outputSchema`.
- `registerTool()` is awaited (a promise since Chrome 151). Each registration gets an `AbortSignal` option.
- `waitForToolsUntil()` (Chrome 160) receives `Promise.allSettled()` over all registrations, so one failed registration cannot mark the other tools as ready too early.
- `execute(input, { signal })` (Chrome 153) rejects with an `AbortError` when the agent has already cancelled the call.
- Annotations use `readOnlyHint`, `untrustedContentHint` and `consequentialHint` (Chrome 154). There are no `debugging` tools.
- Consumers of `getTools()` get `Tool` objects since Chrome 160: read attributes explicitly, use `tool.source ?? tool.window`, and pass the object itself to `executeTool()`.

The WebMCP API is still a Community Group draft and will change before it ships. Check new announcements in the Chrome Built-in AI Early Preview Program against this file.

## Tests

`webmcpTools.test.js` runs every tool against an in-memory editor and checks each result against the tool's `outputSchema`. `webmcpRegistration.test.js` covers native, legacy and polyfill registration, `waitForToolsUntil()`, cancellation, the response headers and the origin trial token (feature, origin and expiry). Both run as part of `npm test`.
