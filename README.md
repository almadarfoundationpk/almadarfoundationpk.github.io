# A little place called us

A lightweight, dependency-free GitHub Pages site made for Urooj. The current published source contains no personal photographs, videos, private chats, or assumed anniversary dates.

## Personalize it

1. Preview the site locally or open it at your configured Pages domain.
2. Select **Studio** and add your own photos or videos. The Studio can rotate photos, add captions, and save anniversary dates for that browser preview.
3. Studio uploads and dates are stored in that browser only. They are **not** uploaded to GitHub and will not appear to another visitor. To publish approved media, add the files to `assets/memories/` and list them in `assets/content.js`:

   ```js
   window.STORY_CONTENT = {
     relationshipAnniversary: "YYYY-MM-DD",
     friendshipAnniversary: "YYYY-MM-DD",
     memories: [
       { src: "assets/memories/our-photo.jpg", type: "image/jpeg", caption: "Write your own caption" },
       { src: "assets/memories/our-video.mp4", type: "video/mp4", caption: "Write your own caption" },
     ],
     music: "assets/music/our-song.mp3",
   };
   ```

4. Put an optional audio file in `assets/music/` and set `music` to its path. Playback starts muted and only plays after the visitor presses **Play music**.
5. Commit and push your chosen files and `assets/content.js` to publish them.

Dates in the example are placeholders, not actual dates. Replace them only after confirming the dates. The site does not add timestamps or date overlays to media, and it does not invent memories. Edit the personal prose, cards, promises, captions, and notes in `assets/content.js`; `index.html` holds the section structure and labels.

## Privacy

The GitHub repository and `hashamsultan.me` are public. Anything committed here—including photos, captions, video, audio, and relationship details—can be viewed or copied by anyone who can access the site. Only publish media Urooj is comfortable sharing. Do not commit private conversations or images without her consent.

The Drive folder could not be accessed from this environment, so no files have been copied from it. Use only media you have verified and have permission to publish.