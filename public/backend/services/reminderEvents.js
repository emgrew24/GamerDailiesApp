// A small message board the reminder routes use to announce that a user's reminders changed
// (created, edited, turned on/off, deleted). The desktop notification scheduler listens
// so it can pick up the change right away instead of waiting for its next check.
//
//   emit:  reminderEvents.emit('changed', userId)
//   listen: reminderEvents.on('changed', (userId) => { ... })

const { EventEmitter } = require('node:events');

module.exports = new EventEmitter();