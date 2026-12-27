"""Name alignment of existing generated proofs is an offline, reversible change."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools/revision'))
from align_inputs import align_body, align_proof


class RevisionNames(unittest.TestCase):
    claim = 'Theorem (example) 1.4. For any A, B, if A is a set then Q(A,B).'
    proof = ('[1.4.1] Let j, k be such that j is a set. Conclude by a rule with j, k: Q(j,k). '
             'We have shown that for any j, k, if j is a set then Q(j,k). '
             'Conclude for any A, B, if A is a set then Q(A,B). QED.')

    def test_keep_references_and_the_parent_statement(self):
        expected = ('[1.4.1] Let A, B be such that A is a set. Conclude by a rule with A, B: Q(A,B). '
                    'We have shown that for any A, B, if A is a set then Q(A,B). '
                    'Conclude for any A, B, if A is a set then Q(A,B). QED.')
        body = '# Note\n' + self.claim + '\n' + self.proof + '\n'
        self.assertEqual(align_body(body), body.replace(self.proof, expected))
        self.assertEqual(align_body(align_body(body)), align_body(body))

    def test_overlap_and_a_bound_name(self):
        claim = 'Theorem (sample) 1.1. For any A, x, if P(A,x) then P(A,x).'
        proof = ('Conclude by j with f: R(f). Let x, y be such that P(x,y). '
                 'Assume for any A, we have R(A). Conclude P(x,y). '
                 'We have shown that for any x, y, if P(x,y) then P(x,y). '
                 'Conclude for any A, x, if P(A,x) then P(A,x). QED.')
        result = align_proof(claim, proof)
        self.assertIn('Let A, x be such that P(A,x). Assume for any y, we have R(y).', result)
        self.assertEqual(result.split('Let ')[0], proof.split('Let ')[0])
        self.assertEqual(result.split('Conclude for any ')[1], proof.split('Conclude for any ')[1])

    def test_a_as_a_variable_and_as_an_article(self):
        claim = self.claim.replace('A, B', 'a, b')
        proof = self.proof.replace('A, B','a, b').replace('by a rule','by a member of a set')
        result = align_proof(claim, proof)
        self.assertIn('Let a, b be such that a is a set.', result)
        self.assertIn('by a member of a set with a, b:', result)

    def test_skip_unrecognised_arity_and_unmatched_closures(self):
        for proof in (self.proof.replace('j, k', 'j, k()'),self.proof.replace('j, k','j, j'),
                      self.proof.replace('Conclude for any', 'Conclude'),
                      self.proof.replace('shown that for any j','shown that for any b')):
            self.assertEqual(align_proof(self.claim,proof),proof)


if __name__=='__main__':
    unittest.main()
