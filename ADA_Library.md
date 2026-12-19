# [ADA] Library

[Read the Library](https://ada-library.pages.dev/) · [Explore dependencies](https://ada-library.pages.dev/map) · [Open the editor](https://ada-library.pages.dev/editor/) · [Workspace](https://ada-library.pages.dev/workspace)

Authors publish theories from their own accounts. The Library starts without bundled editions. New publications appear automatically in the catalogue, theory map and inheritance picker.

Choose **Continue with Google** to register with an existing Google account or sign in with your Library username and password. A new Google user chooses a public username. [Terms of Service](https://ada-library.pages.dev/terms) · [Privacy](https://ada-library.pages.dev/privacy)

Use **Inherit theory** in the editor to build on a published edition. To upload an existing theory, choose **New theory** in your Workspace, then **File → Open file…** in the editor and select your .ada file. Choose **Publish** and confirm **Publish this edition** to publish it under your username. **Save to workspace** keeps a draft private until you choose to publish an edition.

## Website source

[ADA_Website_v9.tar.xz](ADA_Website_v9.tar.xz) contains the complete v9 release, including the website, original editor, build tools, Worker, schema, tests and deployment command. Private drafts and account data are stored separately on Cloudflare.

To preview this version locally with Node.js 24 and npm, run the following in a checkout of this repository.

```sh
tar -xf ADA_Website_v9.tar.xz
cd ADA_Website
bash preview.sh
```

Open [localhost](http://localhost:8787/). See the extracted README for release instructions and tests.

The archive's SHA-256 digest is `38b158db3f64d4abad9b64c0b879b3c0fd5b596807e6274f3c2d6c8c410b37cc`.
