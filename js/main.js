import { Store } from './store.js';
import { UI } from './ui.js';
import { Engine } from './engine.js'; // Nodig om hem op window te zetten
import { startIconObserver } from './icons.js';

// 1. Maak Engine globaal beschikbaar (voor de onclick="" in HTML strings)
window.Engine = Engine;
window.Store = Store; // Handig voor debugging in console
window.UI = UI;

// 2. Start de applicatie
document.addEventListener('DOMContentLoaded', () => {
    Store.init();
    UI.init();
    startIconObserver(); // emoji in de interface -> iconen (js/icons.js)
    Store.askPersistentStorage();
    if(Store.pricesChanged) {
        Store.save();
        UI.alert('💶 Nieuwe transferprijzen', 'Spelers kosten nu wat ze echt waard zijn: <strong>rating, leeftijd en talent</strong> tellen mee. Ook de waarde van jouw spelers is bijgewerkt.<br><br>Op de markt kun je afdingen, en bij een bod op je eigen speler kun je meer vragen. Oude biedingen zijn vervallen.');
    }
    // Windows heeft zelf geen vlag-emoji: die laden we pas na de start, zodat het spel er nooit op wacht
    if(/Windows/.test(navigator.userAgent)) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = 'https://fonts.googleapis.com/css2?family=Noto+Color+Emoji&display=swap';
        document.head.appendChild(link);
    }
});

// 3. PWA: service worker registreren (offline spelen + installeerbaar)
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(err => {
            console.warn('Service worker registratie mislukt:', err);
        });
    });
}