// Remembers which notifications have already been shown, in a small file on this computer,
// so restarting the app doesn't show them all again.
// (It's per-computer on purpose - each device shows its own notifications)

const fs = require('node:fs');

function createFileStore(filePath) {
    return {
        load() {
            try {
                const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
                return data && typeof data.lastShown === 'object' ? data.lastShown : {};
            } catch {
                return {};   // No file yet, or it's unreadable - start fresh
            }
        },

        save(lastShown) {
            // Write to a temp file first so a crash can't leave a half-written file
            const temp = `${filePath}.tmp`;
            fs.writeFileSync(temp, JSON.stringify({ lastShown }));
            fs.renameSync(temp, filePath);
        },
    };
}

module.exports = { createFileStore };