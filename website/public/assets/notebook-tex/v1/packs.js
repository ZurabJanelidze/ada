// See PACKS.md for the design. This module is the contract: the build script
// writes JSON conforming to it, the runtime narrows before trusting it.
export const PACK_INDEX_VERSION = 1;
// Walks the closure rather than filtering on the flag: a default pack may depend
// on an optional one, and installing it alone would still fail to compile.
export function defaultPacks(index) {
    const byId = new Map(index.packs.map((p) => [p.id, p]));
    const wanted = new Set();
    function want(id) {
        if (wanted.has(id))
            return;
        wanted.add(id);
        for (const dep of byId.get(id)?.requires ?? [])
            want(dep);
    }
    for (const pack of index.packs)
        if (!pack.optional)
            want(pack.id);
    return index.packs.filter((p) => wanted.has(p.id));
}
function isStringArray(value) {
    return Array.isArray(value) && value.every((v) => typeof v === "string");
}
function isPackDefinition(value) {
    if (typeof value !== "object" || value === null)
        return false;
    const p = value;
    return (typeof p.id === "string" &&
        typeof p.label === "string" &&
        typeof p.description === "string" &&
        isStringArray(p.packages) &&
        isStringArray(p.requires) &&
        typeof p.optional === "boolean" &&
        typeof p.bytes === "number" &&
        typeof p.hash === "string");
}
// Throws rather than returning a partial index: silently under-reporting what is
// installable reads to the user as "that package is not supported".
export function parsePackIndex(value) {
    if (typeof value !== "object" || value === null) {
        throw new Error("The package index is malformed.");
    }
    const index = value;
    if (index.version !== PACK_INDEX_VERSION) {
        throw new Error(`Unsupported package index version ${String(index.version)} (expected ${PACK_INDEX_VERSION}).`);
    }
    if (!Array.isArray(index.packs) || !index.packs.every(isPackDefinition)) {
        throw new Error("The package index contains a malformed pack.");
    }
    if (typeof index.provides !== "object" ||
        index.provides === null ||
        Object.values(index.provides).some((v) => typeof v !== "string")) {
        throw new Error("The package index has a malformed file map.");
    }
    const ids = new Set(index.packs.map((p) => p.id));
    for (const [file, id] of Object.entries(index.provides)) {
        if (!ids.has(id)) {
            throw new Error(`The package index maps ${file} to unknown pack "${id}".`);
        }
    }
    for (const pack of index.packs) {
        for (const id of pack.requires) {
            // An unresolvable dependency installs a pack that still cannot compile.
            if (!ids.has(id)) {
                throw new Error(`Pack "${pack.id}" requires unknown pack "${id}".`);
            }
        }
    }
    return index;
}
// listings loads its language and misc drivers by number and probes one file
// that never existed in any TeX Live: lstlang0.sty / lstmisc0.sty. listings.sty
// ships in core and handles their absence, and the real drivers (lstlang1-3,
// lstmisc) are bundled, so these two are internal probes, not installable
// packages. Without this a document that compiles perfectly warns "unavailable
// packages: lstlang0.sty, lstmisc0.sty".
const INTERNAL_PROBE = /^lst(?:lang|misc)0\.sty$/;
// A real package is a single bare token like `fancyhdr.sty`. A healthy compile
// also reports probes that are NOT packages: fonts by name, `tex-text.tec`,
// `foo.sty.aux` cascades, and dotted-stem config lookups (`geometry.cfg.sty`).
// kpathsea finds packages by bare name, so anything with a path separator or a
// dot in its stem is a probe — matching only `^token.(sty|cls)$` excludes them.
function isInstallable(file) {
    return /^[^./]+\.(sty|cls)$/.test(file) && !INTERNAL_PROBE.test(file);
}
// Returns both halves: the packs drive the install prompt, and `unsupported`
// must be reported plainly rather than implying an install would help.
export function resolveMissing(index, missingFiles, installed = []) {
    const have = new Set(installed.map((p) => p.id));
    const byId = new Map(index.packs.map((p) => [p.id, p]));
    const wanted = new Set();
    const unsupported = [];
    // Pull in dependencies too, or the install completes and still fails.
    function want(id) {
        if (wanted.has(id) || have.has(id))
            return;
        wanted.add(id);
        for (const dep of byId.get(id)?.requires ?? [])
            want(dep);
    }
    for (const file of missingFiles) {
        const id = index.provides[file];
        // An installed pack that still lacks the file means it is genuinely
        // elsewhere; offering that install again would change nothing.
        if (id && !have.has(id))
            want(id);
        else if (!id && isInstallable(file))
            unsupported.push(file);
    }
    // Index order, so dependencies come before the packs that need them.
    return {
        packs: index.packs.filter((p) => wanted.has(p.id)),
        unsupported
    };
}
