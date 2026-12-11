# Frontend prototype

`index.html` is self-contained (fonts load from Google Fonts, portraits from ESPN; both degrade gracefully). Open it in Chrome for the full Liquid Glass refraction; Safari and Firefox get the blur, rim and specular layers.

Try: tap or click a card, drag the lineup, switch week, switch the feed tab, press ⌘K / Ctrl+K, and use "Simulate live update" to see a live score change propagate. Narrow the window below 1040px for the mobile layout and drag the profile sheet down to dismiss it.

All players, scores, lines and feed items are illustrative fixtures. Team logos are small copies of the NFL marks embedded for the prototype only; production uses `teamIdentity().logo`.
