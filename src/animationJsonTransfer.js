const { normalizeAnimation } = require('./animationNormalization')

function assertAnimationPayload(animation) {
    if (
        !animation ||
        typeof animation !== 'object' ||
        Array.isArray(animation) ||
        (animation.type !== 'text' && animation.type !== 'pixel') ||
        !animation.animation ||
        typeof animation.animation !== 'object'
    ) {
        throw new Error('Uploaded file is not a valid Blinkenstar animation')
    }
}

function serializeAnimationToJson(animation) {
    return JSON.stringify(animation, null, 4)
}

function createImportedAnimation(animation, createId, importedAt = Math.floor(Date.now() / 1000)) {
    assertAnimationPayload(animation)

    const originalId = typeof animation.originalId === 'string' && animation.originalId ? animation.originalId : animation.id
    const imported = {
        ...animation,
        id: createId(),
        creationDate: importedAt,
        author: undefined,
        reviewedAt: undefined,
        modifiedAt: undefined,
        // The position belongs to the exporting library; imports are appended to the current one.
        sortOrder: undefined
    }

    if (originalId) {
        imported.originalId = originalId
    }

    return normalizeAnimation(imported)
}

function parseAnimationJson(json, createId, importedAt = Math.floor(Date.now() / 1000)) {
    return createImportedAnimation(JSON.parse(json), createId, importedAt)
}

// Reads every selected file and keeps the selection order. Invalid files are reported by name instead of aborting the import.
async function importAnimationFiles(files, createId, importedAt = Math.floor(Date.now() / 1000)) {
    const results = await Promise.all(
        Array.from(files || []).map(async (file) => {
            try {
                return { animation: parseAnimationJson(await file.text(), createId, importedAt) }
            } catch (error) {
                return { failedFileName: file.name }
            }
        })
    )

    return {
        animations: results.filter((result) => result.animation).map((result) => result.animation),
        failedFileNames: results.filter((result) => !result.animation).map((result) => result.failedFileName)
    }
}

function buildAnimationJsonFileName(animation) {
    const rawLabel = `${(animation && (animation.name || animation.text || animation.id)) || 'animation'}`
    const safeLabel = rawLabel
        .trim()
        .replace(/[<>:"/\\|?*\u0000-\u001F]+/g, '-')
        .replace(/\s+/g, ' ')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80)

    return `${safeLabel || 'animation'}.json`
}

module.exports = {
    buildAnimationJsonFileName,
    createImportedAnimation,
    importAnimationFiles,
    parseAnimationJson,
    serializeAnimationToJson
}
