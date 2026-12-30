package com.archy.texasholder.global;


public class ConstList
{

	public static String gameVersion = null;

	public static final String GAME_TYPE_TEXAS_HOLDEM = "texas_holden";

	public static final String CMD_LOOK_CARD = "1"; // Look at cards
	public static final String CMD_ADD_BET = "2"; // Raise
	public static final String CMD_FOLLOW_BET = "3"; // Call
	public static final String CMD_DROP_CARD = "4"; // Fold
	public static final String CMD_ALL_IN = "5"; // All in
	public static final String CMD_SITDOWN = "6"; // Sit down
	public static final String CMD_STANDUP = "7"; // Stand up
	public static final String CMD_CHECK = "8";
	public static final String CMD_LEAVE = "106"; // Leave lobby
	public static final String CMD_ROOMINFO = "9"; // Get table info
	public static final String CMD_ROUND_OVER = "rover"; // Round over
	public static final String CMD_WHO_TURN = "wt"; // Whose turn!
	public static final String CMD_SBOT = "sbot"; // Deal hole cards
	public static final String CMD_DBT = "dbt"; // Finish chip distribution
	public static final String CMD_FLUSHACH = "rach"; // Refresh achievements list

    public enum CMD
    {
        CMD_LOOK_CARD("1"),
        CMD_ADD_BET("2"),
        CMD_FOLLOW_BET("3"),
        CMD_DROP_CARD("4"),
        CMD_ALL_IN("5"),
        CMD_SITDOWN("6"),
        CMD_STANDUP("7"),
        CMD_LEAVE("8"),
        CMD_ROOMINFO("9"),
        CMD_ROUND_OVER("10"),
        CMD_WHO_TURN("wt"),
        CMD_SBOT("sbot"),
        CMD_DBT("dbt"),
        CMD_FLUSHACH("rach"),
        CMD_END("end");
        private String cmd;
        CMD(String c)
        {
            this.cmd = c;
        }
        public String value()
        {
            return this.cmd;
        }
    }



    public static final int DROPCARDTIMEEXPIRED = 50 * 1000;


	public enum CardState
	{

        GAME_STATE_CARD_LEVEL_9(19),
        GAME_STATE_CARD_LEVEL_8(18),
        GAME_STATE_CARD_LEVEL_7(17),
        GAME_STATE_CARD_LEVEL_6(16),
        GAME_STATE_CARD_LEVEL_5(15),
        GAME_STATE_CARD_LEVEL_4(14),
        GAME_STATE_CARD_LEVEL_3(13),
        GAME_STATE_CARD_LEVEL_2(12),
        GAME_STATE_CARD_LEVEL_1(11),
        GAME_STATE_CARD_LEVEL_0(10),
        GAME_STATE_CARD_LEVEL_END(-1);

		private int value = 0;
		CardState(int v)
        {
            this.value = v;
        }
        public int value()
        {
            return this.value;
        }
	}


	public enum PlayerGameState
	{
		GAME_STATE_LOOK_CARD(1),
		GAME_STATE_ADD_BET(2),
		GAME_STATE_FOLLOW_BET(3),
		GAME_STATE_DROP_CARD(4),
		GAME_STATE_ALL_END(5),
		GAME_STATE_SITDOWN(6),
		GAME_STATE_STANDUP(7),
		GAME_STATE_LEAVE(8),
		GAME_STATE_ROOMINFO(9),
		
		PLAYER_STATE_WAIT(100),
		PLAYER_STATE_PLAYER(102);
		
		private int value = 0;
		PlayerGameState(int v)
		{
			this.value = v;
		}
		
		public int value()
		{
			return this.value;
		}
	}


	/**
	 * Player career state
	 **/
	public enum PlayerCareerState
	{
		PLAYER_STATE_WAIT(100),
		PLAYER_STATE_PLAYER(102),
		PLAYER_STATE_BANKED(103),
		PLAYER_STATE_SMALLBLIND(104),
		PLAYER_STATE_BIGBLIND(105),
		PLAYER_STATE_LEAVE(106);
		
		private int value;
		PlayerCareerState(int v)
		{
			this.value = v;
		}
		public int value()
		{
			return this.value;
		}
	}

	/**
	 * round state
	*/
	public enum RoundState 
	{	

		Pre_Flop(1),
		Flop(2),
		Turn(3),
		River(4);

		private int value;
		RoundState(int v) {
			this.value = v;
		}
		public int value()
		{
			return this.value;
		}

	}
	
	
	public static final int MAXNUMPLAYEROFROOM = 8;

	/**
	 * Suit ranking: Spades > Hearts > Clubs > Diamonds
	 */
	public static String bt = "D"; // Spades
	public static String ht = "C"; // Hearts
	public static String mh = "B"; // Clubs
	public static String fk = "A"; // Diamonds
	
	public static String[] DebugUidList = new String[]
	{ "10009", "10010", "10086", "10085", "10090" };

}
