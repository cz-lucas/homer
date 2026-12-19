# Tips & Tricks

Here is a collection of neat tips and tricks that Homer users have come up with!

## Dashboard icons

Great source to find service icons

- <https://selfh.st/icons/>
- <https://github.com/homarr-labs/dashboard-icons>

## Use Homer as a custom "new tab" page

#### `by @vosdev`

These extensions for [Firefox](https://addons.mozilla.org/firefox/addon/custom-new-tab-page) and [Chrome & Friends](https://chrome.google.com/webstore/detail/new-tab-changer/occbjkhimchkolibngmcefpjlbknggfh) allow you to have your homer dashboard in your new tab page, while leaving focus on the address bar meaning you can still type right away if you want to search or go to a page that is not on your homer dash.

The Firefox extension loads Homer in an iframe on your new tab page, meaning you have to add `target: '_top'` to each of your items.

```yaml
- name: "Reddit"
  logo: "assets/daily/reddit.png"
  url: "https://reddit.com"
  target: '_top'

- name: "YouTube"
  logo: "assets/daily/youtube.png"
  url: "https://youtube.com"
  target: '_top'
```

## Open Homer ready to search

Add `?search` to Homer's address, in a bookmark for example, to open it with the search bar focused so you can start typing right away. `?search=term` also searches for `term`.

```text
https://homer.example/?search
https://homer.example/?search=git
```

## YAML Anchors

#### `by @JamiePhonic`

Since Homer is configured using YAML, it supports all of YAML's helpful features, such as anchoring!

For example, you can define tags and tag styles for each "item" in a service.
Using Anchoring, you can define all your tags and their styles once like this: (for example)

```yaml
# Some pre-defined tag styles. reference these using <<: *{NAME} inside an item definition; For Example, <<: *Apps
tags:
  Favourite: &Favourite
    - tag: "Favourite"
      tagstyle: "is-medium is-primary"
  CI: &CI
    - tag: "CI"
      tagstyle: "is-medium is-success"
  Apps: &Apps
    - tag: "App"
      tagstyle: "is-medium is-info"
```

and then simply reference these pre-defined (anchored) tags in each item like so:

```yaml
- name: "VS Code"
  logo: "/assets/vscode.png"
  subtitle: "Develop Code Anywhere, On Anything!"
  <<: *Apps # Reference to the predefined "App" Tag
  url: "https://vscode.example.com/"
  target: "_blank" # optional html tag target attribute
```

Then when Homer reads your config, it will substitute your anchors automatically, the above example is equal to:

```yaml
- name: "VS Code"
  logo: "/assets/vscode.png"
  subtitle: "Develop Code Anywhere, On Anything!"
  tag: "App"
  tagstyle: "is-medium is-info"
  url: "https://vscode.example.com/"
  target: "_blank" # optional html tag target attribute
```

The end result is that if you want to update the name or style of any particular tag, just update it once, in the tags section!
Great if you have a lot of services or a lot of tags!

## YAML auto complete with a YAML schema

A lot of editor support auto completion, see <https://www.schemastore.org/json/>  
The homer schema is available here: <https://raw.githubusercontent.com/homer-dashboard/homer/main/.schema/config-schema.json>

For example with IntelliJ you can define:

```yaml
# $schema: https://raw.githubusercontent.com/homer-dashboard/homer/main/.schema/config-schema.json
```

With VSCode you can define it like this:

```yaml
# yaml-language-server: $schema=https://raw.githubusercontent.com/homer-dashboard/homer/main/.schema/config-schema.json
```

## Remotely edit your config with Code Server

#### `by @JamiePhonic`

Homer doesn't yet provide a way to edit your configuration from inside Homer itself, but that doesn't mean it can't be done!

You can setup and use [Code-Server](https://github.com/cdr/code-server) to edit your `config.yml` file from anywhere!

If you're running Homer in docker, you can setup a Code-Server container and pass your homer config directory into it.
Simply pass your homer config directory as an extra -v parameter to your code-server container:

```sh
-v '/your/local/homer/config-dir/':'/config/homer':'rw'
```

This will map your homer config directory (For example, /docker/appdata/homer/) into code-server's `/config/` directory, in a sub folder called `homer`

As a bonus, Code-Server puts the "current folder" as a parameter in the URL bar, so you could add a `links:` entry in Homer that points to your code-server instance with the directory pre-filled for essentially 1 click editing!

For example:

```yml
links:
  - name: Edit config
    icon: fas fa-cog
    url: https://vscode.example.net/?folder=/config/homer
    target: "_blank" # optional html tag target attribute
```

where the path after `?folder=` is the path to the folder where you mounted your homer config INSIDE the Code-Server container.

### Example Code-Server docker create command

```sh
docker create \
  --name=code-server \
  -e PUID=1000 \
  -e PGID=1000 \
  -e TZ=Europe/London \
  -e PASSWORD={YOUR_PASSWORD} `#optional` \
  -e SUDO_PASSWORD={YOUR SUDO_PASSWORD} `#optional` \
  -p 8443:8443 \
  -v /path/to/appdata/config:/config \
  -v /your/local/homer/config-dir/:/config/homer \
  --restart unless-stopped \
  linuxserver/code-server
```

## Get the news headlines in Homer

### Mapping Fields

Most times, the url you're getting headlines from follows a different schema than the one expected by Homer.

For example, if you would like to show jokes from ChuckNorris.io, you'll find that the url <https://api.chucknorris.io/jokes/random> is giving you info like this:

```json
{
  "categories": [],
  "created_at": "2020-01-05 13:42:22.089095",
  "icon_url": "https://assets.chucknorris.host/img/avatar/chuck-norris.png",
  "id": "MR2-BnMBR667xSpQBIleUg",
  "updated_at": "2020-01-05 13:42:22.089095",
  "url": "https://api.chucknorris.io/jokes/MR2-BnMBR667xSpQBIleUg",
  "value": "Chuck Norris can quitely sneak up on himself"
}
```

but... you need that info to be transformed to something like this:

```json
{
  "title": "MR2-BnMBR667xSpQBIleUg",
  "content": "Chuck Norris can quitely sneak up on himself"
}
```

Now, you can do that using the `mapping` field in your `message` configuration. This example would be something like this:

```yml
message:
  url: https://api.chucknorris.io/jokes/random
  mapping:
    title: 'id'
    content: 'value'
```

As you would see, using the ID as a title doesn't seem nice, that's why when a field is empty it would keep the default values, like this:

```yml
message:
  url: https://api.chucknorris.io/jokes/random
  mapping:
    content: 'value'
  title: "Chuck Norris Facts!"
```

and even an error message in case the `url` didn't respond or threw an error:

```yml
message:
  url: https://api.chucknorris.io/jokes/random
  mapping:
    content: 'value'
  title: "Chuck Norris Facts!"
  content: "Message could not be loaded"
```

Fields nested deeper are reached with dots, and list items by their position. For example, <https://icanhazdadjoke.com/slack> answers with `{ "attachments": [{ "text": "…" }] }`:

```yml
message:
  url: https://icanhazdadjoke.com/slack
  mapping:
    content: 'attachments.0.text'
  title: "Dad joke"
```

Keep paths in quotes: unquoted, YAML reads a path like `1.0` as the number `1`.

A mapping also reads [values like the JSON card](customservices.md#json): text with `{field}` placeholders, or a `value` with `where` and `format`. For example, Cloudflare's status, with the number of components that aren't operational:

```yml
message:
  url: https://www.cloudflarestatus.com/api/v2/summary.json
  mapping:
    title: "Cloudflare: {status.description}"
    content:
      value: "{components} components not operational"
      where: { status: ["degraded_performance", "partial_outage", "major_outage"] }
  icon: "fa-solid fa-cloud"
```

#### `by @JamiePhonic`

Homer allows you to set a "message" that will appear at the top of the page, however, you can also supply a `url:`.

If the URL you specified returns a JSON object that defines a `title` and `content` item, homer will replace these values from your `config.yml` with the ones in the returned object.

So, using [Node-Red](https://nodered.org/docs/getting-started/) and a quick flow, you can process an RSS feed to replace the message with a news item!

To get started, simply import [this flow](https://flows.nodered.org/flow/4b6406c9a684c26ace0430dd1826e95d) into your Node-Red instance and change the RSS feed in the "Get News RSS Feed" node to one of your choosing!

So far, the flow has been tested with BBC News and Sky News, however it should be easy to modify the flow to work with other RSS feeds if they don't work out of the box!

## Show any JSON API in a card

The [JSON card](customservices.md#json) reads values from any API that answers with JSON. A few examples, all on APIs that need no key and accept requests from any page.

### A GitHub repository

Stars, watchers and forks, with open issues and pull requests as a badge:

```yaml
- name: "Homer on GitHub"
  type: "JSON"
  icon: "fa-brands fa-github"
  url: "https://github.com/homer-dashboard/homer"
  endpoint: "https://api.github.com/repos/homer-dashboard/homer"
  updateIntervalMs: 600000 # GitHub allows 60 requests an hour without a token
  mapping:
    subtitle:
      - icon: "fa-solid fa-star"
        value: "stargazers_count"
      - icon: "fa-solid fa-eye"
        value: "subscribers_count"
      - icon: "fa-solid fa-code-fork"
        value: "forks_count"
    badges:
      - value: "open_issues_count"
        label: "Open issues and pull requests"
        cap: false
```

GitHub's `watchers_count` is the number of stars: `subscribers_count` holds the watchers.

### A GitHub release

The latest version, with the size of its download and how many times it was downloaded:

```yaml
- name: "Homer release"
  type: "JSON"
  icon: "fa-solid fa-tag"
  url: "https://github.com/homer-dashboard/homer/releases/latest"
  endpoint: "https://api.github.com/repos/homer-dashboard/homer/releases/latest"
  updateIntervalMs: 600000 # GitHub allows 60 requests an hour without a token
  mapping:
    subtitle:
      - icon: "fa-solid fa-tag"
        value: "tag_name"
      - icon: "fa-solid fa-file-zipper"
        value: "assets.0.size"
        format: "displaySize"
      - icon: "fa-solid fa-download"
        value: "assets.0.download_count"
        format: ["displayCount", "download"]
```

### GitHub Actions

The last run on `main`: green when it passed, busy while it runs, red otherwise.

```yaml
- name: "Homer CI"
  type: "JSON"
  icon: "fa-solid fa-gears"
  url: "https://github.com/homer-dashboard/homer/actions"
  endpoint: "https://api.github.com/repos/homer-dashboard/homer/actions/runs?branch=main&event=push&per_page=1"
  updateIntervalMs: 600000
  mapping:
    subtitle: "{workflow_runs.0.display_title}"
    status:
      value: "workflow_runs.0.conclusion"
      online: ["success"]
      busy: [null] # GitHub sends no conclusion while the run is going
      label: "{workflow_runs.0.conclusion}"
```

### A status page

Many status pages, like GitHub's and Cloudflare's, run on Atlassian Statuspage and answer at `/api/v2/summary.json`:

```yaml
- name: "Cloudflare"
  type: "JSON"
  icon: "fa-brands fa-cloudflare"
  url: "https://www.cloudflarestatus.com"
  endpoint: "https://www.cloudflarestatus.com/api/v2/summary.json"
  mapping:
    subtitle: "{status.description}"
    status:
      value: "status.indicator"
      online: ["none"]
      warning: ["minor", "maintenance"]
      offline: ["major", "critical"]
    badges:
      - value: "components"
        where: { status: ["degraded_performance", "partial_outage", "major_outage"] }
        label: "Components not operational"
        tone: "warning"
      - value: "incidents"
        label: "Incidents"
        tone: "danger"
      - value: "components"
        where: { status: "under_maintenance" }
        label: "Under maintenance"
        tone: "neutral"
```

## Write HTML into the dashboard

### Show latest camera feed

#### `by @matheusvellone`

The `message.content` config entry accepts HTML code, so you can add images.
If you use Frigate, or have any `latest.jpg` URL for your camera, you can add it to your dashboard. You can also style the `div`/`img` tags to look nicer on your dashboard.

```yml
message:
  title: Cameras
  content: >
    <div>
      <a href="http://frigate.local:5000/cameras/garage">
        <img src="http://frigate.local:5000/api/garage/latest.jpg?h=220"/>
      </a>
      <a href="http://frigate.local:5000/cameras/backyard">
        <img src="http://frigate.local:5000/api/backyard/latest.jpg?h=220"/>
      </a>
    </div>
```

When using Frigate you can even add a live feed to your dashboard, like this:

```yml
message:
  title: Cameras
  content: >
    <img src="http://frigate.local:5000/api/piscina"/>
```
