"""Export an authenticated public scope when a complete parent ZIP is unavailable."""

from build_reader import once


def install(html):
    # Mark precisely the conclusions imported from public theorem headings.
    # Their status in the editor remains a conclusion. A relative Python
    # replay instead takes them as explicit premises of the parent argument.
    marker = "                            value = A._record('conclusion', target)"
    html = once(html, marker, marker + """
                            if not hasattr(A, '_published_claims'):
                                A._published_claims = set()
                            A._published_claims.add(len(A._steps) - 1)""")

    # Keep all ordinary steps, including native introductions and definitions,
    # on the existing serializer. No main theory or nested proof can use this
    # path, even if its claim is identical to an inherited theorem.
    marker = '''                if owner and i in owner._definition_indices:
                    line = parent + ".learn_definition(" + line + ", origin='axiom')"'''
    html = once(html, marker, marker + """
            elif (parent.startswith('imported_') and steps is A._steps and
                  i in getattr(A, '_published_claims', ())):
                code.append('# Published theorem used as a premise of this replay.')
                line = parent + '.assume(' + literal(statement) + ')'""")

    # A relative replay stays separate from the selected archive. Failing to
    # serialize an unusual declaration must not invalidate the public scope.
    marker = "                    if self.captured_imports and getattr(self,'prepare_replay',False):"
    html = once(html, marker, """                    if self.captured_imports and getattr(self, 'catalogue', False):
                        replay = _python_theory([], [], [], [], self.options, imports, imports_only=True)
                        if 'pythonImports' in replay:
                            self.captured_imports['publicPythonImports'] = replay['pythonImports']
""" + marker)
    return html
