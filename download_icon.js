const https = require('https');
const fs = require('fs');

const file = fs.createWriteStream("icons/icon128.png");
const request = https.get("https://cdn-icons-png.flaticon.com/128/3067/3067160.png", function (response) {
    response.pipe(file);
    file.on('finish', () => {
        file.close();
        console.log("Download Completed");
    });
});
