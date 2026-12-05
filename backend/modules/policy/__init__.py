"""The one audience policy module (Tribe 17 P1, CS-019; REQ-85; D-07, D-59; DR S01).

    from modules.policy import decide, Viewer, Subject, FieldAudience
    decide(viewer, subject, "display_name") -> Decision(allow, reason)

`lattice` holds the levels and typed scopes, `decide` the pure decision, `providers` the fact sources, and
`gate` the CI scan that fails on any audience comparison outside this package.
"""
from .decide import Decision, FieldAudience, Subject, Viewer, decide, is_public, may_set
from .lattice import (CampusScope, InvitedCampusesScope, OwnerScope, PublicScope, RecipientsScope, Scope, TribeScope,
                      UnknownAudience, from_doc, narrowest, to_doc)

__all__ = ["Decision", "FieldAudience", "Subject", "Viewer", "decide", "is_public", "may_set", "CampusScope",
           "InvitedCampusesScope",
           "OwnerScope", "PublicScope", "RecipientsScope", "Scope", "TribeScope", "UnknownAudience", "from_doc",
           "narrowest", "to_doc"]
