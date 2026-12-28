"""Enable dependency-aware proof editing and browser-local receipts in ADA Local."""

from editor_confirmations import install as confirmations
from editor_status import install as status


def install(html):
    # The proof display uses the same portable data as the Lab. Actual
    # confirmation requires a strict worker check or a matching local receipt.
    return confirmations(status(html, standalone=True), standalone=True)
