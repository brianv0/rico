# Code blocks

For this site, we'll put our HTML pages in the **templates/registration/** directory.

> [!NOTE]
> Your folder structure should now look like the below:
>
> ```plain
> django_local_library/   # Django top level project folder
>   catalog/
>   locallibrary/
>   templates/
>     registration/
> ```

To make the **templates** directory visible to the template loader we need to add it in the template search path.

## Highlighted

```js
/* a comment that runs
   over the edited line
   and ends here */
const greeting = `hello
  ${name}`;
export function run(a, b) {
  return a * b;
}
```

## In a list

1. Install it:

   ```bash
   npm install --save rico
   npm run build
   ```

2. Done.

## Lines added only

```yaml
name: ci
on: push
jobs: {}
```

## Lines removed only

```toml
name = "rico"
port = 8080
```

## Long and blank lines

```text
first
second
curl -sS https://example.com/api/v1/releases/latest --header 'Accept: application/json' --header 'X-Trace: 0123456789abcdef0123456789abcdef' --output /tmp/releases/latest.json --retry 3 --retry-delay 2 --channel beta
last
```

## Rewritten

```python
import antigravity
```

## Indented code

    make new
    make test

Closing paragraph.
