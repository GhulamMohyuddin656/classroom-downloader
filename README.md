# Classroom Bulk Downloader

A Chrome extension for collecting files linked from a Google Classroom class and downloading selected files in one go.

## Install

1. Unzip the extension and keep the `classroom-downloader` folder somewhere permanent. Chrome loads the extension from this folder, so do not move or delete it afterward.
2. In Chrome, open [`chrome://extensions`](chrome://extensions).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and select the `classroom-downloader` folder containing `manifest.json`.

## Use

1. Open the class in Google Classroom and select the **Classwork** tab. Refresh the page if it was already open when you installed the extension.
2. Click **⬇ Download files** at the bottom right of the page.
3. Click **Find all files**. The extension expands and scrolls through posts, adding their linked files to the list. You can click the button again to stop the scan.
4. Search by filename, untick files you do not want, or use **Select all** and **Select none**.
5. Set the folder name if desired, then click **Download**. Files are saved under `Downloads/<folder name>/`; the folder name defaults to the class name.

## File formats

- Google Docs are downloaded as Word (`.docx`).
- Google Slides are downloaded as PowerPoint (`.pptx`).
- Google Sheets are downloaded as Excel (`.xlsx`).
- PDFs and other uploaded files are downloaded in their original format.

## Notes and troubleshooting

- If Chrome asks where to save every file, turn off **Ask where to save each file before downloading** in [`chrome://settings/downloads`](chrome://settings/downloads).
- Files that a teacher has restricted from downloading may fail.
- If you use multiple Google accounts, open Classroom with the account enrolled in the class.
- If the extension does not appear, confirm that you loaded the folder containing `manifest.json`, then refresh the Classroom tab.
