"""Offline UBL 2.1 structure validation against the OASIS distribution."""
from hashlib import sha256
from pathlib import Path
import subprocess
import sys
import tempfile
from zipfile import ZipFile
from lxml import etree

archive=Path(sys.argv[1])
expected="60b80d76394a8a2add90723ecb8e0e2e9d826775de9749df37a72d60703f86ed"
if sha256(archive.read_bytes()).hexdigest()!=expected:
    raise ValueError("Check OASIS UBL-2.1.zip SHA-256")
root=Path(__file__).resolve().parents[1]
generate="""
import {sandboxInvoiceFixture} from './einvoicing/sandbox-fixture.mjs';
import {mapBatiPilotInvoice} from './einvoicing/batipilot-adapter.mjs';
const result=mapBatiPilotInvoice(sandboxInvoiceFixture());
if(!result.ok)throw Error(result.issues.join(','));
process.stdout.write(result.xml);
"""
xml=subprocess.check_output(['node','--input-type=module','-e',generate],cwd=root)
parser=etree.XMLParser(no_network=True,resolve_entities=False)
doc=etree.fromstring(xml,parser)
with tempfile.TemporaryDirectory() as tmp, ZipFile(archive) as distribution:
    for name in distribution.namelist():
        if name.startswith('xsd/') and name.endswith('.xsd'):
            distribution.extract(name,tmp)
    schema=etree.XMLSchema(etree.parse(str(Path(tmp)/'xsd/maindoc/UBL-Invoice-2.1.xsd'),parser))
    schema.assertValid(doc)
    for tag,amount in [('TaxExclusiveAmount','150.00'),('TaxInclusiveAmount','175.00'),('PayableAmount','175.00')]:
        assert doc.findtext('.//{*}LegalMonetaryTotal/{*}'+tag)==amount,tag
    doc.find('{*}IssueDate').text='2026-02-31'
    assert not schema.validate(doc)
print("UBL 2.1 XSD valid, totals verified, invalid date rejected")
