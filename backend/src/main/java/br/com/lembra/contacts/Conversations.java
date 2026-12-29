package br.com.lembra.contacts;

import br.com.lembra.common.ConflictException;
import br.com.lembra.common.NotFoundException;
import br.com.lembra.common.PageResult;
import br.com.lembra.common.RuleException;
import br.com.lembra.common.Texts;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

/**
 * "Falei hoje" and the talk notes, the same for people and companies. The contact received must be the logged-in
 * broker's, and locked (lockedOfBroker) in log, undo and correct, which run inside the caller's transaction.
 */
@Service
public class Conversations {
    static final int LIMIT = 500;

    /** Both are optional: with neither, it is the plain "Falei hoje". */
    public record Request(@Size(max = 500, message = "Use até 500 caracteres.") String text, LocalDate returnDate) {}

    /** The values to go back to, and the note to erase, if one was created. */
    public record Undo(Long conversationId, @NotNull(message = "Informe a data.") LocalDate lastContact, LocalDate returnDate) {}

    /** "shown" is the text the screen was showing, exactly as received from the server. */
    public record Correction(@Size(max = 500, message = "Use até 500 caracteres.") String text, String shown) {}

    public record Item(Long id, LocalDate talkedOn, String text) {}

    public record Previous(LocalDate lastContact, LocalDate returnDate) {}

    /** "contact" is the response of the person or company; "previous" is how it was before. */
    public record Logged<R>(R contact, Item conversation, Previous previous) {}

    private final ConversationRepository conversations;

    Conversations(ConversationRepository conversations) { this.conversations = conversations; }

    public <C extends Contact, R> Logged<R> log(C contact, Request request, Function<C, R> response) {
        ContactKey owner = contact.key();
        String text = Texts.blankToNull(request.text());
        var previous = new Previous(contact.getLastContact(), contact.getReturnDate());
        contact.talk(request.returnDate());
        Item created = null;
        if (text != null) { // the lock on the contact makes simultaneous requests count one after the other
            if (conversations.countByPersonIdAndCompanyId(owner.personId(), owner.companyId()) >= LIMIT)
                throw new RuleException("text", "Este cadastro já tem 500 anotações. Apague alguma na ficha para anotar mais.");
            created = item(conversations.save(new Conversation(owner, contact.getLastContact(), text)));
        }
        return new Logged<>(response.apply(contact), created, previous);
    }

    public void undo(Contact contact, Undo request) {
        if (request.conversationId() != null) delete(contact, request.conversationId());
        contact.restore(request.lastContact(), request.returnDate());
    }

    public PageResult<Item> page(Contact contact, int page) {
        ContactKey owner = contact.key();
        return PageResult.from(conversations.findByPersonIdAndCompanyIdOrderByTalkedOnDescIdDesc(
                owner.personId(), owner.companyId(), PageResult.request(page)), Conversations::item);
    }

    /** Changes only the text of a note: the contact and the day of the talk stay as they are. */
    public Item correct(Contact contact, Long conversationId, Correction request) {
        Conversation conversation = of(contact, conversationId);
        String text = Texts.blankToNull(request.text());
        if (text == null)
            throw new RuleException("text", "Escreva o que ficou combinado. Para tirar a anotação, use Apagar.");
        if (!text.equals(conversation.getText())) { // equal is a repeated request, after a lost response
            if (!conversation.getText().equals(request.shown())) throw new ConflictException(Map.of(), item(conversation));
            conversation.correct(text);
        }
        return item(conversation);
    }

    public void delete(Contact contact, Long conversationId) {
        conversations.delete(of(contact, conversationId));
    }

    private Conversation of(Contact contact, Long conversationId) {
        ContactKey owner = contact.key();
        return conversations.findByIdAndPersonIdAndCompanyId(conversationId, owner.personId(), owner.companyId())
                .orElseThrow(NotFoundException::new);
    }

    /** The newest note of each of these contacts, in one query. Contacts without notes are not in the map. */
    public Map<ContactKey, Item> latestOf(List<? extends Contact> contacts) {
        if (contacts.isEmpty()) return Map.of();
        List<ContactKey> owners = contacts.stream().map(Contact::key).toList();
        return conversations.latest(owners.stream().map(ContactKey::personId).filter(Objects::nonNull).toList(),
                        owners.stream().map(ContactKey::companyId).filter(Objects::nonNull).toList())
                .stream().collect(Collectors.toMap(Conversation::owner, Conversations::item));
    }

    private static Item item(Conversation c) { return new Item(c.getId(), c.getTalkedOn(), c.getText()); }
}
