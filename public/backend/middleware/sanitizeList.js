// Used to sanitize the html from lists before getting saved to the database

const sanitizeHtml = require('sanitize-html');

const COLOR = [/^#[0-9a-f]{3,8}$/i, /^rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*(,\s*[\d.]+\s*)?\)$/i, /^transparent$/i];

function sanitizeNote(html) {
    return sanitizeHtml(html, {
        allowedTags: ['h1','h2','h3','h4','p','br','hr','ul','ol','li','blockquote',
                      'table','tbody','tr','td','span','b','strong','i','em','u'],
        allowedAttributes: {
            span:  ['style'],
            ul:    ['class'],
            table: ['class'],
        },
        allowedClasses: {
            ul:    ['square-list'],
            table: ['table', 'table-bordered'],
        },
        allowedStyles: {
            span: { 'background-color': COLOR },   // Only highlights are saved
        },
    });
}

module.exports = { sanitizeNote };