"""Check the release identity and every document and SQL file inside the NuGet archive."""
from pathlib import Path
from sys import argv
from xml.etree import ElementTree
from zipfile import ZipFile

_, filename, url, commit, tag = argv
package = Path(filename)


def require(condition, reason):
    if not condition:
        raise SystemExit(reason)


with ZipFile(package) as archive:
    require(archive.testzip() is None, 'Corrupt package')
    require(len(set(archive.namelist())) == len(archive.namelist()), 'Duplicate package entry')
    spec, = (name for name in archive.namelist() if name.endswith('.nuspec'))
    metadata = ElementTree.fromstring(archive.read(spec)).find('{*}metadata')
    source = metadata.find('{*}repository')
    require(source.get('url') == url and source.get('commit') == commit, 'Wrong repository or commit')
    version = metadata.findtext('{*}version')
    identity = metadata.findtext('{*}id')
    require(package.name == f'{identity}.{version}.nupkg', 'Package name disagrees with metadata')
    if tag:
        require(tag == f'v{version}', f'Tag {tag} does not match manifest version {version}')

    files = [Path('manifest.yaml'), Path('README.md'), *Path('help').rglob('*.md'), *Path('sql').rglob('*.sql')]
    expected = {'connector/' + path.as_posix() for path in files}
    expected.update({'connector/connector.wasm', spec, '_rels/.rels', '[Content_Types].xml'})
    require(set(archive.namelist()) == expected, f'Unexpected or missing entries: {expected ^ set(archive.namelist())}')
    for path in files:
        require(archive.read('connector/' + path.as_posix()) == path.read_bytes(), f'Package differs from {path}')
    print(f'Checked {identity} {version} from {commit} including {len(files)} source files.')
