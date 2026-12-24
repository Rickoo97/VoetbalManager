import { Store } from './store.js';
import { UI } from './ui.js';
import { Engine } from './engine.js'; // Nodig om hem op window te zetten
import { startIconObserver } from './icons.js';
import { App } from './app.js';

// 1. Maak Engine globaal beschikbaar (voor de onclick="" in HTML strings)
window.Engine = Engine;
window.Store = Store; // Handig voor debugging in console
window.UI = UI;
window.App = App;

// 2. Start de applicatie
document.addEventListener('DOMContentLoaded', () => {
    try {
        Store.init();
        UI.init();
        startIconObserver(); // emoji in de interface -> iconen (js/icons.js)
    } finally {
        document.getElementById('boot')?.remove(); // laadscherm uit index.html
    }
    App.init(); // installeren, updates, terugknop en offline (js/app.js)
    Store.askPersistentStorage();
    Engine.resumeHalftime();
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
